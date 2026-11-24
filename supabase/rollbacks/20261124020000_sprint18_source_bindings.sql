begin;
drop function if exists app_private.s18_source_options(text,text,uuid,text,int,int),
 app_private.s18_source(text,text,text,text,uuid,boolean),
 app_private.s18_native_checker(uuid,uuid,boolean),app_private.s18_owner_aliases(uuid,uuid),app_private.s18_source_permission(text);
commit;
