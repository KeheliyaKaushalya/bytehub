-- Fresh development project only. Existing tables cause a rollback.
begin;
create table public.user_profiles(
 id uuid primary key references auth.users, full_name text, phone text, address text,
 is_admin boolean not null default false, created_at timestamptz not null default now()
);
create table public.categories(
 id uuid primary key default gen_random_uuid(), name text not null check(length(trim(name)) between 1 and 80),
 image_url text not null default ''
);
create unique index unique_category on public.categories(lower(trim(name)));
create table public.products(
 id uuid primary key default gen_random_uuid(), category_id uuid not null references public.categories on delete restrict,
 name text not null check(trim(name)<>''), description text, image_url text, featured boolean not null default false,
 price numeric(12,2) not null check(price>=0 and price<'NaN'), stock_quantity integer not null check(stock_quantity>=0),
 created_at timestamptz not null default now()
);
create index products_category on public.products(category_id);
create table public.cart_items(
 user_id uuid references public.user_profiles on delete cascade, product_id uuid references public.products on delete cascade,
 quantity integer not null check(quantity>0), primary key(user_id,product_id)
);
create table public.orders(
 id uuid primary key default gen_random_uuid(), user_id uuid not null references public.user_profiles,
 total_amount numeric(18,2) not null, status text not null default 'pending'
 check(status in ('pending','processing','shipped','delivered','cancelled')),
 tracking_number text, created_at timestamptz not null default now()
);
create index my_orders on public.orders(user_id,created_at desc);
create table public.order_items(
 id uuid primary key default gen_random_uuid(), order_id uuid not null references public.orders,
 product_id uuid references public.products on delete set null, product_name text not null,
 unit_price numeric(12,2) not null, quantity integer not null check(quantity>0)
);
create index items_by_order on public.order_items(order_id);
create table public.faqs(id uuid primary key default gen_random_uuid(),question text not null,answer text not null,sort_order integer default 1);
create table public.contacts(id uuid primary key default gen_random_uuid(), name text not null,email text not null,subject text,message text not null,created_at timestamptz default now());

create function public.bytehub_profile() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.user_profiles(id,full_name,phone,address)
 values(new.id,new.raw_user_meta_data->>'full_name',new.raw_user_meta_data->>'phone',new.raw_user_meta_data->>'address');
 return new;
end $$;
create trigger bytehub_registration after insert on auth.users for each row execute function public.bytehub_profile();

create function public.bytehub_admin() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.user_profiles where id=auth.uid() and is_admin)
$$;
create function public.set_admin(target uuid,enabled boolean) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.bytehub_admin() or target=auth.uid() then raise exception 'Access denied'; end if;
 update public.user_profiles set is_admin=enabled where id=target;
 if not found then raise exception 'No such user'; end if;
end $$;

do $$
declare t text;
begin
 foreach t in array array['user_profiles','categories','products','cart_items','orders','order_items','faqs','contacts'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated',t);
  execute format('grant select on public.%I to authenticated',t);
 end loop;
 foreach t in array array['categories','products','faqs'] loop
  execute format('grant select on public.%I to anon',t);
  execute format('grant insert,update,delete on public.%I to authenticated',t);
  execute format('create policy browse on public.%I for select to anon,authenticated using(true)',t);
  execute format('create policy manage on public.%I for all to authenticated using(public.bytehub_admin()) with check(public.bytehub_admin())',t);
 end loop;
end $$;
grant update(full_name,phone,address) on public.user_profiles to authenticated;
create policy view_profile on public.user_profiles for select to authenticated using(id=auth.uid() or public.bytehub_admin());
create policy edit_profile on public.user_profiles for update to authenticated using(id=auth.uid()) with check(id=auth.uid());
grant insert,update,delete on public.cart_items to authenticated;
create policy own_cart on public.cart_items for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy view_orders on public.orders for select to authenticated using(user_id=auth.uid() or public.bytehub_admin());
create policy view_items on public.order_items for select to authenticated using(exists(select from public.orders where id=order_id));
grant update(status,tracking_number) on public.orders to authenticated;
create policy manage_orders on public.orders for update to authenticated using(public.bytehub_admin());
grant insert(name,email,subject,message) on public.contacts to authenticated,anon;
create policy submit_contact on public.contacts for insert to authenticated,anon with check(length(trim(message))>=10);
create policy read_contact on public.contacts for select to authenticated using(public.bytehub_admin());

-- Bind the order to the exact rows locked, even if a second tab adds another product.
create function public.checkout_cart(expected jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare
 customer uuid:=auth.uid(); purchase uuid:=gen_random_uuid(); line record;
 snapshot jsonb:='{}'; amount numeric:=0; ids uuid[]:='{}';
begin
 if customer is null then raise exception 'Sign in first'; end if;
 for line in select p.id,p.price,p.stock_quantity,c.quantity from public.cart_items c
  join public.products p on p.id=c.product_id where c.user_id=customer order by p.id for update of c,p
 loop
  if line.quantity>line.stock_quantity then raise exception 'Insufficient stock'; end if;
  snapshot:=snapshot||jsonb_build_object(line.id::text,jsonb_build_array(line.quantity,line.price));
  ids:=array_append(ids,line.id);
  amount:=amount+line.price*line.quantity;
 end loop;
 if snapshot='{}' or snapshot is distinct from expected then raise exception 'Empty or changed cart'; end if;
 insert into public.orders(id,user_id,total_amount) values(purchase,customer,amount);
 insert into public.order_items(order_id,product_id,product_name,unit_price,quantity)
 select purchase,p.id,p.name,p.price,c.quantity from public.cart_items c join public.products p on p.id=c.product_id
 where c.user_id=customer and p.id=any(ids);
 update public.products p set stock_quantity=p.stock_quantity-c.quantity from public.cart_items c
 where c.user_id=customer and p.id=c.product_id and p.id=any(ids);
 delete from public.cart_items where user_id=customer and product_id=any(ids);
 return purchase;
end $$;

create function public.bytehub_status() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.status<>new.status then
  if old.status in ('delivered','cancelled') then raise exception 'Order is closed'; end if;
  if new.status='cancelled' then
   update public.products p set stock_quantity=p.stock_quantity+i.quantity from public.order_items i
   where i.order_id=old.id and p.id=i.product_id;
  end if;
 end if;
 return new;
end $$;
create trigger bytehub_order_status before update of status on public.orders for each row execute function public.bytehub_status();
revoke all on function public.bytehub_profile(),public.bytehub_status(),public.bytehub_admin(),public.checkout_cart(jsonb),public.set_admin(uuid,boolean) from public,anon,authenticated;
grant execute on function public.bytehub_admin(),public.checkout_cart(jsonb),public.set_admin(uuid,boolean) to authenticated;
commit;
