import { randomUUID } from 'node:crypto';

// Disposable source-directory model for the local demo and SQL regression tests.
// Identifiers are generated for each run. Categories are public taxonomy labels.
export async function setupInformationDirectory(db) {
  const accounts={};
  const org=randomUUID();
  await db.query('insert into public.app_organizations values($1,true)',[org]);
  await db.exec('create table public.work_categories(country text,trade text)');
  const categories={
    Malaysia:['FACTORY WORKER','Petrol Pump','Plantation Worker','Service Sector','Super Shop'],
    'Saudi Arabia':['ABASHIK HOTEL','COFFESHOP WORKER','FACTORY WORKER','FOOD DELIVERY BIKE','FOOD DELIVERY BIKE RIDER',
      'FOOD DELIVERY CAR','FOOD DELIVERY CAR DRIVER','FREE VISA','INDOR CLEANER','RESTAURANTS WORKER','WAREHOUSE WORKER'],
  };
  for(const [country,trades] of Object.entries(categories))
    for(const trade of trades) await db.query('insert into public.work_categories values($1,$2)',[country,trade]);
  for (const agency of ['alislah','srp','thawabet','mahmuda','ayman']) {
    const subject=randomUUID();
    accounts[agency]=subject;
    await db.query('insert into auth.users values($1,now(),false,null,null)',[subject]);
    if(agency==='alislah'){
      await db.exec("insert into public.staff_list values(107,'Staff',true)");
      await db.query("insert into public.app_memberships values($1,'staff_list','107',$2,true,now(),'management',array['portal.management'])",[org,subject]);
    }else{
      await db.exec(`create schema ${agency};create schema ${agency}_private;
        create table ${agency}.staff_list(id bigint primary key,role text,on_ad boolean);
        create table ${agency}_private.memberships(auth_user_id uuid,staff_id bigint,access_role text,
          active boolean,verified_at timestamptz,verified_by uuid);
        insert into ${agency}.staff_list values(107,'Staff',true);
        create or replace function public.app_my_${agency}_access() returns jsonb stable language sql as $$
          select jsonb_build_object('company','${agency}','id',staff_id,'role',access_role)
          from ${agency}_private.memberships where auth_user_id=auth.uid() and active and verified_at is not null
        $$`);
      await db.query(`insert into ${agency}_private.memberships values($1,107,'staff',true,now(),$1)`,[subject]);
    }
    if (agency!=='srp') await db.query("insert into ai_private.test_chat_eligible values($1,'107')",[agency]);
  }
  // ADS alone does not establish a current verified authenticated staff mapping.
  await db.exec("insert into public.staff_list values(901,'Staff',true);insert into ai_private.test_chat_eligible values('alislah','901')");
  return accounts;
}
