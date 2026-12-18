-- Optional sample for an empty development catalog.
with category as (insert into public.categories(name,image_url) values('Graphics cards','/image/cat-1.png') returning id)
insert into public.products(category_id,name,price,stock_quantity,featured,image_url,description)
select id,'Demo GPU',95000,3,true,'/image/cat-1.png','Sample listing for checkout tests.' from category;
