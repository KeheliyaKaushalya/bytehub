-- Apply once after 008. Leave historical support messages unchanged.
begin;
alter table public.contacts add constraint contact_fields check (
  char_length(name) between 2 and 100 and name ~ '[^[:space:]].*[^[:space:]]'
  and char_length(email) <= 254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
  and char_length(subject) <= 160
  and char_length(message) <= 4000
  and char_length(regexp_replace(message,'^[[:space:]]+|[[:space:]]+$','','g')) >= 10
) not valid;

-- Keep historical IDs even when an account is later removed.
create table public.admin_role_events (
  id uuid primary key default gen_random_uuid(),
  changed_at timestamptz not null default clock_timestamp(),
  actor_id uuid not null,
  target_id uuid not null,
  enabled boolean not null
);
alter table public.admin_role_events enable row level security;
revoke all on public.admin_role_events from public, anon, authenticated;
grant select on public.admin_role_events to authenticated;
create policy read_role_events on public.admin_role_events for select
  to authenticated using (public.bytehub_admin());

create or replace function public.set_admin(target uuid, enabled boolean)
returns void language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  previous boolean;
begin
  if actor is null or target is null or enabled is null or target = actor then
    raise exception 'Access denied';
  end if;
  -- Lock in UUID order and recheck the caller after any competing change.
  perform id from public.user_profiles where id in (actor,target) order by id for update;
  if not exists (select 1 from public.user_profiles where id=actor and is_admin) then
    raise exception 'Access denied';
  end if;
  select is_admin into strict previous from public.user_profiles where id=target;
  if previous = enabled then return; end if;
  update public.user_profiles set is_admin=enabled where id=target;
  insert into public.admin_role_events(actor_id,target_id,enabled) values(actor,target,enabled);
end $$;
revoke all on function public.set_admin(uuid,boolean) from public,anon;
grant execute on function public.set_admin(uuid,boolean) to authenticated;
commit;
