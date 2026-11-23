begin;
drop function if exists public.s16_marketing_channel(text,text,text,text,int,int);
drop function if exists app_private.s16_channel_history(text);
drop function if exists app_private.s16_channel_metrics(text,jsonb);
drop function if exists app_private.s16_channel_metric(text,jsonb);
drop function if exists app_private.s16_channel_part(text,text,text,text,int,int,jsonb);
drop function if exists app_private.s16_channel_flags(uuid,bigint,text);
commit;
