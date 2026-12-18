-- ByteHub catalog. Safe to rerun. Keep all existing catalog and order records.
begin;
alter table public.products add column if not exists brand text;
-- Backfill only original sample records whose IDs and names still match.
with samples(code,model,manufacturer) as (values
 (101,'AMD Ryzen 5 5600','AMD'),
 (102,'AMD Ryzen 5 7600','AMD'),
 (103,'Intel Core i5-12400F','Intel'),
 (201,'Sapphire Pulse Radeon RX 6600 8GB','Sapphire'),
 (202,'MSI GeForce RTX 4060 Ventus 2X Black 8GB','MSI'),
 (203,'Gigabyte GeForce RTX 4070 Super Windforce OC 12GB','Gigabyte'),
 (301,'MSI B550M PRO-VDH WIFI','MSI'),
 (302,'Gigabyte B650 Eagle AX','Gigabyte'),
 (303,'ASUS Prime B660M-A D4','ASUS'),
 (401,'Kingston Fury Beast 16GB DDR4-3200','Kingston'),
 (402,'Corsair Vengeance 32GB DDR5-6000','Corsair'),
 (403,'G.Skill Ripjaws V 32GB DDR4-3600','G.Skill'),
 (501,'Kingston NV2 500GB','Kingston'),
 (502,'WD Black SN770 1TB','WD'),
 (503,'Samsung 990 Pro 2TB','Samsung'),
 (601,'Corsair CX550','Corsair'),
 (602,'MSI MAG A650BN','MSI'),
 (603,'Corsair RM850e','Corsair'),
 (701,'Cooler Master MasterBox Q300L','Cooler Master'),
 (702,'Corsair 4000D Airflow','Corsair'),
 (703,'NZXT H5 Flow','NZXT'),
 (801,'DeepCool AG400','DeepCool'),
 (802,'Thermalright Peerless Assassin 120 SE','Thermalright'),
 (803,'Arctic Liquid Freezer III 240','Arctic'),
 (901,'LG 24MR400-B','LG'),
 (902,'AOC 24G4','AOC'),
 (903,'Dell G2724D','Dell'),
 (1001,'Logitech K120','Logitech'),
 (1002,'Redragon K552 Kumara','Redragon'),
 (1003,'Keychron K2 V2','Keychron'),
 (1101,'Logitech G102 Lightsync','Logitech'),
 (1102,'Razer DeathAdder Essential','Razer'),
 (1103,'Logitech G304 Lightspeed','Logitech'),
 (1201,'HyperX Cloud Stinger 2','HyperX'),
 (1202,'Razer BlackShark V2 X','Razer'),
 (1203,'Logitech G435 Lightspeed','Logitech')
)
update public.products p set brand=s.manufacturer from samples s
where p.id=md5('bytehub-product-v1-'||s.code)::uuid and p.name=s.model and p.brand is null;

create index if not exists bytehub_brand on public.products(lower(brand));
create index if not exists bytehub_price on public.products(price,id);
create index if not exists bytehub_new on public.products(created_at desc,id);

-- Ordinary caller permissions and row-level policies still apply.
create or replace function public.search_catalog(
 q text default '', category_ids uuid[] default '{}', makers text[] default '{}',
 min_price numeric default null, max_price numeric default null,
 available boolean default false, picks boolean default false,
 ordering text default 'featured', page_no integer default 1, suggestions boolean default false
) returns jsonb language sql stable security invoker set search_path='' as $$
with input as (
 select lower(trim(left(coalesce(q,''),100))) as phrase
), matched as materialized (
 select p.id,p.name,p.price,p.featured,p.created_at,
 case when lower(p.name)=phrase then 0 when starts_with(lower(p.name),phrase) then 1
 when strpos(lower(p.name),phrase)>0 then 2 else 3 end as relevance
 from public.products p join public.categories c on c.id=p.category_id cross join input
 where (cardinality(category_ids)=0 or p.category_id=any(category_ids))
 and (cardinality(makers)=0 or lower(p.brand)=any(makers))
 and (min_price is null or p.price>=min_price) and (max_price is null or p.price<=max_price)
 and (not available or p.stock_quantity>0) and (not picks or p.featured)
 and not exists (
  select from regexp_split_to_table(phrase,'[[:space:]]+') token
  where strpos(lower(concat_ws(' ',p.name,p.brand,c.name,p.description)),token)=0
 )
), slice as (
 select m.id,row_number() over w as position from matched m
 window w as (order by
  case when ordering='low' then m.price end,
  case when ordering='high' then m.price end desc,
  case when ordering='name' then lower(m.name) end,
  case when ordering='new' then m.created_at end desc,
  m.relevance,m.featured desc,lower(m.name),m.id)
 order by position
 limit case when suggestions then 5 else 12 end
 offset case when suggestions then 0 else (greatest(page_no,1)::bigint-1)*12 end
)
select jsonb_build_object(
 'total',(select count(*) from matched),
 'items',coalesce((select jsonb_agg(jsonb_build_object(
 'id',p.id,'name',p.name,'price',p.price,'image_url',p.image_url,'stock_quantity',p.stock_quantity,
 'brand',p.brand,'featured',p.featured,'categories',jsonb_build_object('name',c.name)
 ) order by s.position) from slice s join public.products p on p.id=s.id join public.categories c on c.id=p.category_id),'[]'),
 'categories',case when not suggestions then (select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name) order by lower(name)),'[]') from public.categories) end,
 'brands',case when not suggestions then (select coalesce(jsonb_agg(display order by lower(display)),'[]') from
 (select min(brand) as display from public.products where trim(brand)<>'' group by lower(brand)) b) end
);
$$;
revoke all on function public.search_catalog(text,uuid[],text[],numeric,numeric,boolean,boolean,text,integer,boolean) from public;
grant execute on function public.search_catalog(text,uuid[],text[],numeric,numeric,boolean,boolean,text,integer,boolean) to anon,authenticated;
commit;
