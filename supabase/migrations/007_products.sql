-- Run once after 006_admin. The new bucket contains public catalog images only.
begin;
alter table public.products
 add column sku text check(sku is null or (sku=btrim(sku) and length(sku) between 1 and 48)),
 add column variant_group text,
 add column variant_label text,
 add column gallery text[] not null default '{}' check(cardinality(gallery)<=5 and array_position(gallery,null) is null),
 add column specifications jsonb not null default '{}' check(jsonb_typeof(specifications)='object' and octet_length(specifications::text)<=16000),
 add column product_version bigint not null default 1,
 add constraint product_option_pair check(
 (variant_group is null and variant_label is null) or
 (variant_group is not null and variant_label is not null and
 variant_group=btrim(variant_group) and variant_label=btrim(variant_label) and
 length(variant_group) between 1 and 80 and length(variant_label) between 1 and 50));
create unique index product_sku on public.products(lower(sku)) where sku is not null;
create unique index product_options on public.products(category_id,variant_group,lower(variant_label)) where variant_group is not null;

create function public.bytehub_product_revision() returns trigger language plpgsql set search_path='' as $$
begin
 new.product_version:=old.product_version+1;
 return new;
end $$;
create trigger product_revision before update on public.products for each row execute function public.bytehub_product_revision();

-- Abort rather than changing the visibility of an existing bucket.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('bytehub-catalog','bytehub-catalog',true,5242880,array['image/jpeg','image/png','image/webp']);
create policy bytehub_catalog_upload on storage.objects for insert to authenticated with check(
 bucket_id='bytehub-catalog' and public.bytehub_admin() and
 name ~ '^[0-9a-f-]{36}[.](jpg|png|webp)$');
commit;
