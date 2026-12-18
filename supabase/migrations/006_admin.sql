-- ByteHub operations. Apply once after 005_builder.
begin;
alter table public.products add column reorder_point integer not null default 5 check(reorder_point>=0);

create table public.stock_history(
 id bigint generated always as identity primary key,
 product_id uuid not null,
 before_qty integer not null, after_qty integer not null,
 before_point integer not null, after_point integer not null,
 changed_at timestamptz not null default now(), actor uuid
);
create index stock_history_product on public.stock_history(product_id,id desc);
alter table public.stock_history enable row level security;
revoke all on public.stock_history from public,anon,authenticated;
grant select on public.stock_history to authenticated;
create policy read_stock_history on public.stock_history for select to authenticated using(public.bytehub_admin());
create function public.record_stock() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.stock_history(product_id,before_qty,after_qty,before_point,after_point,actor)
 values(new.id,old.stock_quantity,new.stock_quantity,old.reorder_point,new.reorder_point,auth.uid());
 return new;
end $$;
revoke all on function public.record_stock() from public,anon,authenticated;
create trigger stock_updates after update of stock_quantity,reorder_point on public.products
for each row when (old.stock_quantity<>new.stock_quantity or old.reorder_point<>new.reorder_point)
execute function public.record_stock();

create function public.admin_overview(days integer default 30) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare today date:=(now() at time zone 'Asia/Colombo')::date;
 first_day date:=today-days+1;
begin
 if not public.bytehub_admin() or days is null or days not in(7,30,90) then raise exception 'Access denied or invalid period'; end if;
 return (
 with sales as (
 select id,total_amount,(coalesce(status_changed_at,created_at) at time zone 'Asia/Colombo')::date sold
 from public.orders where status='delivered' and coalesce(status_changed_at,created_at)>= (first_day::timestamp at time zone 'Asia/Colombo') and coalesce(status_changed_at,created_at)<=now()
 ), daily as (
 select first_day+n day_key,coalesce(sum(s.total_amount),0) amount from generate_series(0,days-1) n left join sales s on s.sold=first_day+n group by n
 ), leaders as (
 select i.product_id, max(i.product_name) name,sum(i.quantity) units,sum(i.quantity*i.unit_price) amount
 from public.order_items i join sales s on s.id=i.order_id
 group by i.product_id,case when i.product_id is null then i.product_name end
 order by amount desc,name limit 5
 ), recent as (
 select id,status,total_amount,created_at from public.orders order by created_at desc,id limit 5
 ), alerts as (
 select id,name,stock_quantity,reorder_point from public.products where stock_quantity<=reorder_point order by stock_quantity,name,id limit 5
 )
 select jsonb_build_object(
 'total',coalesce(sum(total_amount),0),'delivered',count(*),
 'series',(select jsonb_agg(d order by d.day_key) from daily d),
 'leaders',coalesce((select jsonb_agg(l order by l.amount desc,l.name) from leaders l),'[]'),
 'alerts',coalesce((select jsonb_agg(a order by a.stock_quantity,a.name) from alerts a),'[]'),
 'recent',coalesce((select jsonb_agg(r order by r.created_at desc) from recent r),'[]'),
 'pending',(select count(*) from public.orders where status='pending'),
 'orders',(select count(*) from public.orders),
 'users',(select count(*) from public.user_profiles),
 'products',(select count(*) from public.products),
 'out',(select count(*) from public.products where stock_quantity=0),
 'low',(select count(*) from public.products where stock_quantity between 1 and reorder_point)
 ) from sales);
end $$;

create function public.admin_inventory(term text default '',bucket text default 'all',page_no int default 1) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
begin
 if not public.bytehub_admin() or page_no is null or page_no<1 or bucket is null or bucket not in('all','low','out','alerts','healthy') then raise exception 'Access denied or invalid filter'; end if;
 return (with matches as (
 select p.id,p.name,c.name category,p.stock_quantity qty,p.reorder_point point
 from public.products p join public.categories c on c.id=p.category_id
 where strpos(lower(p.name||' '||c.name),lower(trim(term)))>0
 and case bucket when 'out' then p.stock_quantity=0 when 'low' then p.stock_quantity between 1 and p.reorder_point
 when 'alerts' then p.stock_quantity<=p.reorder_point when 'healthy' then p.stock_quantity>p.reorder_point else true end
 ), batch as (select * from matches order by qty,name,id limit 12 offset (page_no::bigint-1)*12)
 select jsonb_build_object('total',(select count(*) from matches),'items',coalesce(jsonb_agg(b order by qty,name,id),'[]')) from batch b);
end $$;
revoke all on function public.admin_overview(integer),public.admin_inventory(text,text,integer) from public,anon;
grant execute on function public.admin_overview(integer),public.admin_inventory(text,text,integer) to authenticated;
commit;
