-- Apply after 004_checkout. Existing product permissions and RLS still apply.
begin;
alter table public.products
 add column if not exists builder_slot text check(builder_slot in ('cpu','board','ram','gpu','ssd','psu','case','cooler')),
 add column if not exists builder_specs jsonb not null default '{}' check(jsonb_typeof(builder_specs)='object');

-- Map only the original demo records. Unknown ratings stay blank for staff review.
with parts(code,model,slot,specs) as (values
 (101,'AMD Ryzen 5 5600','cpu','{"socket": "AM4", "memory": "DDR4"}'),
 (102,'AMD Ryzen 5 7600','cpu','{"socket": "AM5", "memory": "DDR5"}'),
 (103,'Intel Core i5-12400F','cpu','{"socket": "LGA1700"}'),
 (201,'Sapphire Pulse Radeon RX 6600 8GB','gpu','{}'),
 (202,'MSI GeForce RTX 4060 Ventus 2X Black 8GB','gpu','{}'),
 (203,'Gigabyte GeForce RTX 4070 Super Windforce OC 12GB','gpu','{}'),
 (301,'MSI B550M PRO-VDH WIFI','board','{"socket": "AM4", "memory": "DDR4", "size": "Micro-ATX"}'),
 (302,'Gigabyte B650 Eagle AX','board','{"socket": "AM5", "memory": "DDR5", "size": "ATX"}'),
 (303,'ASUS Prime B660M-A D4','board','{"socket": "LGA1700", "memory": "DDR4", "size": "Micro-ATX"}'),
 (401,'Kingston Fury Beast 16GB DDR4-3200','ram','{"memory": "DDR4"}'),
 (402,'Corsair Vengeance 32GB DDR5-6000','ram','{"memory": "DDR5"}'),
 (403,'G.Skill Ripjaws V 32GB DDR4-3600','ram','{"memory": "DDR4"}'),
 (501,'Kingston NV2 500GB','ssd','{}'),
 (502,'WD Black SN770 1TB','ssd','{}'),
 (503,'Samsung 990 Pro 2TB','ssd','{}'),
 (601,'Corsair CX550','psu','{"watts": "550"}'),
 (602,'MSI MAG A650BN','psu','{"watts": "650"}'),
 (603,'Corsair RM850e','psu','{"watts": "850"}'),
 (701,'Cooler Master MasterBox Q300L','case','{"boards": "Micro-ATX, Mini-ITX"}'),
 (702,'Corsair 4000D Airflow','case','{"boards": "ATX, Micro-ATX, Mini-ITX"}'),
 (703,'NZXT H5 Flow','case','{}'),
 (801,'DeepCool AG400','cooler','{}'),
 (802,'Thermalright Peerless Assassin 120 SE','cooler','{}'),
 (803,'Arctic Liquid Freezer III 240','cooler','{}')
)
update public.products p set builder_slot=b.slot,builder_specs=b.specs::jsonb
from parts b where p.id=md5('bytehub-product-v1-'||b.code)::uuid and p.name=b.model
and p.builder_slot is null and p.builder_specs='{}'
and p.category_id=md5('bytehub-cat-v1-'||(b.code/100))::uuid;

-- One transaction for the entire selection. Only the calling customer's cart is visible.
create or replace function public.add_build(parts jsonb) returns void
language plpgsql security invoker set search_path='' as $$
declare
 item record;
 total int:=0;
 processed int:=0;
 uid uuid:=auth.uid();
begin
 if uid is null or jsonb_typeof(parts) is distinct from 'array' or jsonb_array_length(parts) not between 1 and 8 then
  raise exception 'Invalid selection';
 end if;
 for item in select p.*,x.price expected,x.slot wanted,x.specs snapshot from public.products p
 join jsonb_to_recordset(parts) x(id uuid,price numeric,slot text,specs jsonb) on p.id=x.id
 order by p.id loop
  processed:=processed+1;
  if item.builder_slot is null or item.builder_slot is distinct from item.wanted or
     item.price is distinct from item.expected or item.builder_specs is distinct from item.snapshot then
    raise exception 'Selection changed';
  end if;
  insert into public.cart_items as c(user_id,product_id,quantity) values(uid,item.id,1)
  on conflict(user_id,product_id) do update set quantity=c.quantity+1
  returning quantity into total;
  if total>item.stock_quantity then raise exception 'Insufficient stock'; end if;
 end loop;
 if processed<>jsonb_array_length(parts) or (select count(distinct id) from jsonb_to_recordset(parts) x(id uuid) join public.products using(id))<>jsonb_array_length(parts)
 then raise exception 'Missing or duplicate part'; end if;
end $$;
revoke all on function public.add_build(jsonb) from public,anon;
grant execute on function public.add_build(jsonb) to authenticated;
commit;
