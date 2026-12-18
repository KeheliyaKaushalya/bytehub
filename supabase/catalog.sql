-- ByteHub Phase 1 development catalog. Run this single statement in a new SQL Editor tab.
-- Inserts missing examples only. Rerunning restores deleted samples. Prices and stock are illustrative.
with groups_data as (
select * from (values
 (1,'Processors','M24 24H76V76H24Z M36 36H64V64H36Z M36 14V24M50 14V24M64 14V24M36 76V86M50 76V86M64 76V86M14 36H24M14 50H24M14 64H24M76 36H86M76 50H86M76 64H86'),
 (2,'Graphics cards','M8 22V78M8 28H92V70H8M22 70V77H62V70 M19 49a13 13 0 1 0 26 0a13 13 0 1 0 -26 0M55 49a13 13 0 1 0 26 0a13 13 0 1 0 -26 0M32 43V55M26 49H38M68 43V55M62 49H74'),
 (3,'Motherboards','M18 11H82V89H18ZM30 22H56V48H30ZM66 21V52M73 21V52M30 63H70M30 75H55M18 32H12V46H18'),
 (4,'Memory','M6 30H94V65H6ZM16 40H26V54H16ZM35 40H45V54H35ZM54 40H64V54H54ZM73 40H83V54H73ZM14 72H45M54 72H86'),
 (5,'SSD storage','M8 32H92V68H8ZM22 42H40V58H22ZM49 42H67V58H49ZM80 41V60M87 41V60'),
 (6,'Power supplies','M12 19H88V81H12ZM20 50a21 21 0 1 0 42 0a21 21 0 1 0 -42 0M30 50a11 11 0 1 0 22 0a11 11 0 1 0 -22 0M71 34H80V46H71ZM71 58H80M71 65H80'),
 (7,'PC cases','M22 12H78V85H22ZM56 12V85M30 85V91M70 85V91M30 30a9 9 0 1 0 18 0a9 9 0 1 0 -18 0M30 64a9 9 0 1 0 18 0a9 9 0 1 0 -18 0M65 22H70'),
 (8,'CPU cooling','M15 15H85V85H15ZM21 50a29 29 0 1 0 58 0a29 29 0 1 0 -58 0M43 50a7 7 0 1 0 14 0a7 7 0 1 0 -14 0M50 43Q27 27 50 21M57 50Q73 27 79 50M50 57Q73 73 50 79M43 50Q27 73 21 50'),
 (9,'Monitors','M8 18H92V70H8ZM8 59H92M50 70V83M31 83H69M28 44L40 32M40 46L55 31'),
 (10,'Keyboards','M5 26H95V74H5ZM16 39H20M30 39H34M44 39H48M58 39H62M72 39H83M16 51H25M35 51H39M49 51H53M63 51H67M77 51H83M16 63H23M32 63H68M77 63H83'),
 (11,'Mice','M25 42Q25 13 50 13Q75 13 75 42V57Q75 87 50 87Q25 87 25 57ZM25 45H75M50 13V27M50 36V45M47 27H53V36H47Z'),
 (12,'Headsets','M16 54V47a34 34 0 0 1 68 0V54M16 49H30V79H16Q5 65 16 49ZM84 49H70V79H84Q95 65 84 49ZM78 79Q74 89 50 89M43 89H53')
) as g(n,category,outline)
),

bh_samples as (
select * from (values
-- Stable number, category, product, summary, price, stock, featured
 (101,1,'AMD Ryzen 5 5600','6-core AM4 processor for a DDR4 build.',32900,12,false),
 (102,1,'AMD Ryzen 5 7600','6-core AM5 desktop processor for a DDR5 system.',59900,8,true),
 (103,1,'Intel Core i5-12400F','LGA1700 desktop CPU. Requires a separate graphics card.',36900,7,false),
 (201,2,'Sapphire Pulse Radeon RX 6600 8GB','Compact dual-fan graphics for 1080p games.',84900,5,false),
 (202,2,'MSI GeForce RTX 4060 Ventus 2X Black 8GB','Dual-fan gaming card with 8GB GDDR6.',119900,6,true),
 (203,2,'Gigabyte GeForce RTX 4070 Super Windforce OC 12GB','Triple-fan card for a 1440p gaming build.',249900,2,false),
 (301,3,'MSI B550M PRO-VDH WIFI','Micro-ATX AM4 motherboard with DDR4 and Wi-Fi.',41900,10,false),
 (302,3,'Gigabyte B650 Eagle AX','ATX AM5 board with DDR5 and wireless networking.',68900,5,true),
 (303,3,'ASUS Prime B660M-A D4','Micro-ATX LGA1700 board for DDR4 builds.',42900,4,false),
 (401,4,'Kingston Fury Beast 16GB DDR4-3200','Two 8GB desktop modules for a dual-channel setup.',15900,16,false),
 (402,4,'Corsair Vengeance 32GB DDR5-6000','Matched pair of 16GB desktop memory modules.',38900,9,true),
 (403,4,'G.Skill Ripjaws V 32GB DDR4-3600','Two 16GB modules for DDR4 workstations.',27900,4,false),
 (501,5,'Kingston NV2 500GB','M.2 NVMe drive for a compact boot volume.',12900,15,false),
 (502,5,'WD Black SN770 1TB','PCIe 4.0 M.2 SSD for applications and games.',25900,10,true),
 (503,5,'Samsung 990 Pro 2TB','High-capacity NVMe storage for editing and game libraries.',58900,3,false),
 (601,6,'Corsair CX550','550W 80 Plus Bronze ATX power supply.',18900,9,false),
 (602,6,'MSI MAG A650BN','650W 80 Plus Bronze unit for a mainstream build.',22900,8,false),
 (603,6,'Corsair RM850e','850W fully modular power supply for higher-power builds.',49900,3,false),
 (701,7,'Cooler Master MasterBox Q300L','Compact case for Micro-ATX or Mini-ITX systems.',18900,6,false),
 (702,7,'Corsair 4000D Airflow','ATX mid-tower with a ventilated front panel.',32900,5,true),
 (703,7,'NZXT H5 Flow','Mid-tower case with a mesh front and glass side panel.',35900,0,false),
 (801,8,'DeepCool AG400','Single-tower air cooler with a 120mm fan.',9500,10,false),
 (802,8,'Thermalright Peerless Assassin 120 SE','Dual-tower air cooler for desktop processors.',16900,6,false),
 (803,8,'Arctic Liquid Freezer III 240','Liquid CPU cooler with a 240mm radiator.',37900,3,false),
 (901,9,'LG 24MR400-B','23.8-inch Full HD IPS display for everyday use.',36900,12,false),
 (902,9,'AOC 24G4','23.8-inch Full HD gaming display with a 180Hz refresh rate.',54900,6,true),
 (903,9,'Dell G2724D','27-inch QHD gaming monitor with an adjustable stand.',104900,2,false),
 (1001,10,'Logitech K120','Full-size USB keyboard with a number pad.',4900,22,false),
 (1002,10,'Redragon K552 Kumara','Compact mechanical keyboard without a number pad.',12900,8,false),
 (1003,10,'Keychron K2 V2','75% mechanical keyboard with Bluetooth and USB connectivity.',31900,4,false),
 (1101,11,'Logitech G102 Lightsync','Wired gaming mouse with six programmable buttons.',7900,18,true),
 (1102,11,'Razer DeathAdder Essential','Right-handed wired mouse with a contoured grip.',8500,9,false),
 (1103,11,'Logitech G304 Lightspeed','Wireless gaming mouse powered by one AA battery.',14900,5,false),
 (1201,12,'HyperX Cloud Stinger 2','Wired over-ear gaming headset with a swivel microphone.',15900,8,false),
 (1202,12,'Razer BlackShark V2 X','Lightweight wired gaming headset with a boom microphone.',18900,6,false),
 (1203,12,'Logitech G435 Lightspeed','Wireless headset with Bluetooth and Lightspeed connectivity.',26900,0,false)
) as p(code,n,model,details,price,qty,featured)
),

-- Standalone vector illustrations. The image has no external dependencies.
bh_art as (
select g.n,g.category,p.code,p.model,p.details,p.price,p.qty,p.featured,
'data:image/svg+xml;base64,' || replace(encode(convert_to(
 format($svg$<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 260" width="360" height="260">
<defs><radialGradient id="bg" cx=".7" cy=".25" r="1"><stop stop-color="%s"/><stop offset="1" stop-color="#101129"/></radialGradient></defs>
<rect width="360" height="260" rx="16" fill="url(#bg)"/>
<circle cx="180" cy="128" r="99" stroke="#fff" opacity=".13" fill="none"/>
<path d="%s" transform="translate(90 38) scale(1.8)" stroke="#e4e1ff" fill="none" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
<text x="18" y="26" font-family="sans-serif" font-size="12" fill="#ccc6ff" letter-spacing="2">BYTEHUB</text>
<text x="342" y="240" text-anchor="end" font-family="sans-serif" font-size="13" fill="#eeeaff">%s</text></svg>$svg$,
 (array['#5443bf','#274c98','#773aa5','#225e79'])[1+coalesce(p.code,0)%4],
 g.outline,upper(g.category)), 'UTF8'),'base64'),chr(10),'') as art
from groups_data g left join (select * from bh_samples union all
 select null,n,null,null,null,null,null from groups_data) p using(n)
),
new_categories as (
 insert into public.categories(id,name,image_url)
 select md5('bytehub-cat-v1-'||n)::uuid,category,art from bh_art where code is null
 on conflict do nothing returning id,name
),
available as (
 select id,name from public.categories union all select id,name from new_categories
),
new_products as (
 insert into public.products(id,category_id,name,description,price,stock_quantity,featured,image_url)
 select md5('bytehub-product-v1-'||a.code)::uuid,c.id,a.model,a.details,a.price,a.qty,a.featured,a.art
 from bh_art a join available c on c.id=coalesce(
   (select id from available where lower(trim(name))=lower(a.category)),
   md5('bytehub-cat-v1-'||a.n)::uuid)
 where a.code is not null and not exists (
   select 1 from public.products p where lower(trim(p.name))=lower(a.model)
 )
 on conflict do nothing returning featured,stock_quantity
),
all_products as (
 select featured,stock_quantity from public.products union all select * from new_products
)
select (select count(*) from available) as categories,
 count(*) as products,count(*) filter(where featured) as featured,
 count(*) filter(where stock_quantity=0) as out_of_stock,
 (select count(*) from new_categories) as categories_added,
 (select count(*) from new_products) as products_added
from all_products;
