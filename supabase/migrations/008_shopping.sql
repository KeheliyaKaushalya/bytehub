-- Run once after 007_products. Each product ID represents one sellable option.
begin;
create table public.wishlist (
 user_id uuid not null default auth.uid() references public.user_profiles(id) on delete cascade,
 product_id uuid not null references public.products(id) on delete cascade,
 saved_at timestamptz not null default now(),
 primary key(user_id,product_id)
);
alter table public.wishlist enable row level security;
revoke all on public.wishlist from public,anon,authenticated;
grant select,delete,insert(product_id) on public.wishlist to authenticated;
create policy personal_list on public.wishlist for all to authenticated
 using (user_id=auth.uid()) with check(user_id=auth.uid());

create table public.product_reviews (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.user_profiles(id) on delete cascade,
 product_id uuid not null references public.products(id) on delete cascade,
 rating smallint not null check(rating between 1 and 5),
 body text not null check(length(body)<=1200),
 updated_at timestamptz not null default now(),
 unique(user_id,product_id)
);
create index reviews_by_product on public.product_reviews(product_id,updated_at desc,id);
alter table public.product_reviews enable row level security;
revoke all on public.product_reviews from public,anon,authenticated;
-- Only these functions expose reviews. Public results omit customer and order identifiers.
create function public.can_review(item uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from public.orders o join public.order_items i on i.order_id=o.id
  where o.user_id=auth.uid() and i.product_id=item and o.status='delivered')
$$;
create function public.rate_product(item uuid, stars integer, comment_text text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not public.can_review(item) then raise exception 'Delivered order required'; end if;
 insert into public.product_reviews(user_id,product_id,rating,body)
 values(auth.uid(),item,stars,trim(comment_text))
 on conflict(user_id,product_id) do update set rating=excluded.rating,body=excluded.body,updated_at=now();
end $$;
create function public.remove_review(review_id uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 delete from public.product_reviews where id=review_id and (user_id=auth.uid() or public.bytehub_admin());
 if not found then raise exception 'Review unavailable'; end if;
end $$;
create function public.product_ratings(items uuid[]) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_object_agg(product_id,stats),'{}') from (
 select product_id,jsonb_build_object('score',round(avg(rating),1),'count',count(*)) stats
 from public.product_reviews where product_id=any(items[1:100]) group by product_id
 ) ratings
$$;
create function public.read_reviews(item uuid,page_no integer default 1) returns jsonb
language sql stable security definer set search_path='' as $$
 with relevant as (select id,rating,body,updated_at,coalesce(user_id=auth.uid(),false) mine
 from public.product_reviews where product_id=item),
 batch as (select * from relevant order by updated_at desc,id limit 5 offset (greatest(1,page_no)::bigint-1)*5)
 select jsonb_build_object('eligible',public.can_review(item),'admin',public.bytehub_admin(),
 'own',(select to_jsonb(r) from relevant r where mine),
 'count',count(*),'score',round(avg(rating),1),
 'rows',coalesce((select jsonb_agg(b order by updated_at desc,id) from batch b),'[]'))
 from relevant
$$;
revoke all on function public.can_review(uuid),public.rate_product(uuid,integer,text),public.remove_review(uuid),public.product_ratings(uuid[]),public.read_reviews(uuid,integer) from public,anon,authenticated;
grant execute on function public.rate_product(uuid,integer,text),public.remove_review(uuid) to authenticated;
grant execute on function public.product_ratings(uuid[]),public.read_reviews(uuid,integer) to anon,authenticated;
commit;
