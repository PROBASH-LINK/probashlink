-- Test users must already exist in the isolated Supabase Auth project.
insert into lead_routing.agency(id,position,approved,receiving,connection_verified_until)
values ('agency-six',10,true,true,now()+interval '1 day'),('agency-seven',11,true,true,now()+interval '1 day');

insert into lead_routing.staff(agency,id,position,auth_user_id,membership_verified_until,staff_role,active,lead_permission,suspended,on_leave)
values ('agency-six','fixture',1,'__STAFF_A__',now()+interval '1 day','Staff',true,true,false,false),
       ('agency-seven','fixture',1,'__STAFF_B__',now()+interval '1 day','Staff',true,true,false,false);

insert into lead_routing.marketplace_member(agency,staff,subject,role,active,verified_until)
select agency,id,auth_user_id,'staff',true,now()+interval '1 day' from lead_routing.staff
where agency in ('agency-six','agency-seven') and id='fixture';

with inquiries as (
  insert into lead_routing.conversation(account,peer_key,kind,inquiry_key,campaign,topic,agency,staff,version)
  values ('1316430438228100',repeat('6',64),'inquiry','fixture-six','fixture','Synthetic WhatsApp inquiry','agency-six','fixture',1),
         ('1316430438228100',repeat('7',64),'inquiry','fixture-seven','fixture','Synthetic Messenger inquiry','agency-seven','fixture',1)
  returning id,agency
)
insert into lead_routing.official_meta_thread(channel,account,peer,inquiry)
select case when agency='agency-six' then 'whatsapp' else 'messenger' end,
       case when agency='agency-six' then '1495328603655136' else '1444015505466912' end,
       case when agency='agency-six' then '15550000001' else '15550000002' end,id
from inquiries;
