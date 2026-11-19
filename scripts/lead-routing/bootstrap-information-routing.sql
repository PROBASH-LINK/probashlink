-- Run on the Central project after 20261121000200. A repeat preserves edits.
-- Only existing AL ISLAH country/trade labels and verified Central staff enter.
-- Information coverage means an agency may answer a question about a category.
begin;
set local search_path=pg_catalog,lead_routing;
create temporary table reviewed_marketplace_topics on commit drop as
with labels(source_country,country,source_trade,work,bn,en) as (values
  ('Malaysia','malaysia','FACTORY WORKER','factory-worker','কারখানার কর্মী','Factory worker'),
  ('Malaysia','malaysia','Petrol Pump','petrol-pump','পেট্রোল পাম্প','Petrol station'),
  ('Malaysia','malaysia','Plantation Worker','plantation-worker','বাগানের কর্মী','Plantation worker'),
  ('Malaysia','malaysia','Service Sector','service-sector','সেবা খাত','Service sector'),
  ('Malaysia','malaysia','Super Shop','super-shop','সুপার শপ','Supermarket'),
  ('Saudi Arabia','saudi-arabia','ABASHIK HOTEL','residential-hotel','আবাসিক হোটেল','Residential hotel'),
  ('Saudi Arabia','saudi-arabia','COFFESHOP WORKER','coffee-shop-worker','কফি শপের কর্মী','Coffee shop worker'),
  ('Saudi Arabia','saudi-arabia','FACTORY WORKER','factory-worker','কারখানার কর্মী','Factory worker'),
  ('Saudi Arabia','saudi-arabia','FOOD DELIVERY BIKE','food-delivery-bike','বাইকে খাবার সরবরাহ','Food delivery by bike'),
  ('Saudi Arabia','saudi-arabia','FOOD DELIVERY BIKE RIDER','food-delivery-bike','বাইকে খাবার সরবরাহ','Food delivery by bike'),
  ('Saudi Arabia','saudi-arabia','FOOD DELIVERY CAR','food-delivery-car','গাড়িতে খাবার সরবরাহ','Food delivery by car'),
  ('Saudi Arabia','saudi-arabia','FOOD DELIVERY CAR DRIVER','food-delivery-car','গাড়িতে খাবার সরবরাহ','Food delivery by car'),
  ('Saudi Arabia','saudi-arabia','INDOR CLEANER','indoor-cleaner','ভবনের ভেতরে পরিচ্ছন্নতার কাজ','Indoor cleaner'),
  ('Saudi Arabia','saudi-arabia','RESTAURANTS WORKER','restaurant-worker','রেস্তোরাঁর কর্মী','Restaurant worker'),
  ('Saudi Arabia','saudi-arabia','WAREHOUSE WORKER','warehouse-worker','গুদামের কর্মী','Warehouse worker')
), observed as (
  select distinct btrim(country) as country,btrim(trade) as trade from public.work_categories
)
select 'info-'||l.country||'-'||l.work as id,l.country,l.work,l.bn,l.en,
  'AL ISLAH work_categories · '||l.source_country||' · '||string_agg(l.source_trade,' / ' order by l.source_trade) as source
from labels l join observed o on (o.country,o.trade)=(l.source_country,l.source_trade)
group by l.source_country,l.country,l.work,l.bn,l.en;

do $setup$
begin
  perform from marketplace_directory_control where singleton for update;
  if exists(select from marketplace_directory_control where singleton and initialized_at is not null) then return; end if;
  if (select count(*) from pg_temp.reviewed_marketplace_topics)<>13 or
     (select count(*) from marketplace_profile where agency in ('alislah','srp','thawabet','mahmuda','ayman') and published)<>5 then
    raise exception 'Reviewed categories or five public agency identities have changed'; end if;
  if exists(select from marketplace_service s join pg_temp.reviewed_marketplace_topics t on s.id=t.id or s.campaign=t.id) or
     exists(select from campaign_agency ca join pg_temp.reviewed_marketplace_topics t on ca.campaign=t.id) then
    raise exception 'Information campaign already exists; reconcile its existing settings'; end if;
  lock table agency,staff in share row exclusive mode;
  insert into marketplace_service(id,campaign,country,work,title_bn,title_en,publication_source,published_at,opportunity_type)
    select id,id,country,work,bn,en,source,statement_timestamp(),'information' from pg_temp.reviewed_marketplace_topics;
  insert into campaign_agency(campaign,agency,enabled)
    select t.id,a.id,true from pg_temp.reviewed_marketplace_topics t cross join agency a
    where a.id in('alislah','srp','thawabet','mahmuda','ayman');
  update agency set approved=true,receiving=true where id in('alislah','srp','thawabet','mahmuda','ayman');
  perform lead_routing.discover_marketplace_staff(true);
  update marketplace_directory_control set initialized_at=statement_timestamp() where singleton;
  perform lead_routing.refresh_marketplace_directory(true);
end $setup$;
commit;
