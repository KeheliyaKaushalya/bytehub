-- Run once after 001_foundation.sql. Existing orders keep a null address snapshot.
begin;
create table public.saved_addresses (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null default auth.uid() references public.user_profiles(id) on delete cascade,
 label text not null check(length(trim(label)) between 1 and 40),
 address text not null check(length(trim(address)) between 5 and 500),
 created_at timestamptz not null default now()
);
create index saved_addresses_owner on public.saved_addresses(user_id,created_at);
alter table public.saved_addresses enable row level security;
revoke all on public.saved_addresses from public,anon,authenticated;
grant select,delete,insert(label,address),update(label,address) on public.saved_addresses to authenticated;
create policy own_addresses on public.saved_addresses for all to authenticated
 using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));

alter table public.orders add column delivery_address text;
create function public.bytehub_delivery_snapshot() returns trigger
language plpgsql set search_path='' as $$
begin
 select nullif(trim(address),'') into new.delivery_address
 from public.user_profiles where id=new.user_id;
 return new;
end $$;
revoke all on function public.bytehub_delivery_snapshot() from public,anon,authenticated;
create trigger bytehub_delivery before insert on public.orders
 for each row execute function public.bytehub_delivery_snapshot();
commit;
