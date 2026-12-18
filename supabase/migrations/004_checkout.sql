-- Phase 5. Run once, after migrations 001 through 003.
begin;
alter table public.orders
 add column recipient_name text,
 add column recipient_phone text,
 add column delivery_note text,
 add column payment_method text check(payment_method='cod'),
 add column checkout_key uuid,
 add column status_changed_at timestamptz,
 add constraint unique_customer_checkout unique(user_id,checkout_key);

-- Only the validated wrapper can invoke the original stock-locking transaction.
revoke execute on function public.checkout_cart(jsonb) from public,anon,authenticated;

create function public.place_order(expected jsonb, request_id uuid, recipient text, phone text, destination text, instructions text default '')
returns uuid language plpgsql security definer set search_path='' as $$
declare
 customer uuid:=auth.uid();
 purchase uuid;
 cleaned_phone text:=regexp_replace(phone,'[[:space:]()-]','','g');
begin
 if customer is null or request_id is null then raise exception 'Sign in and retry'; end if;
 perform pg_advisory_xact_lock(hashtextextended(customer::text,0));
 select id into purchase from public.orders where user_id=customer and checkout_key=request_id;
 if found then return purchase; end if;
 if coalesce(length(trim(recipient)),0) not between 2 and 100 or recipient !~ '[^[:space:]]'
 or coalesce(cleaned_phone,'') !~ '^(0|[+]94)[1-9][0-9]{8}$'
 or coalesce(length(trim(destination)),0) not between 8 and 500 or destination !~ '[^[:space:]]'
 or length(coalesce(instructions,''))>300 then raise exception 'Invalid delivery details'; end if;

 purchase:=public.checkout_cart(expected);
 update public.orders set recipient_name=trim(recipient),recipient_phone=cleaned_phone,
 delivery_address=trim(destination),delivery_note=nullif(trim(instructions),''),
 payment_method='cod',checkout_key=request_id,status_changed_at=now() where id=purchase;
 return purchase;
end $$;

create function public.cancel_pending_order(purchase_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 update public.orders set status='cancelled'
 where id=purchase_id and user_id=auth.uid() and status='pending';
 if not found then raise exception 'Order unavailable or no longer pending'; end if;
end $$;

-- The existing trigger from 001 calls this function on each status change.
create or replace function public.bytehub_status() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.status=new.status then return new; end if;
 if not ((old.status='pending' and new.status in ('processing','cancelled'))
 or (old.status='processing' and new.status in ('shipped','cancelled'))
 or (old.status='shipped' and new.status='delivered')) then
  raise exception 'Order is closed or transition is invalid';
 end if;
 if new.status='cancelled' then
  update public.products p set stock_quantity=p.stock_quantity+i.quantity from public.order_items i
  where i.order_id=old.id and p.id=i.product_id;
 end if;
 new.status_changed_at:=now();
 return new;
end $$;
revoke all on function public.place_order(jsonb,uuid,text,text,text,text),public.cancel_pending_order(uuid) from public,anon,authenticated;
grant execute on function public.place_order(jsonb,uuid,text,text,text,text),public.cancel_pending_order(uuid) to authenticated;
commit;
