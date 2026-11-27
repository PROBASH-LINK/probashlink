-- After removing the Sprint 17 public center, remove its read adapters and dedicated indexes.
-- Original journals, receipts, dates, ownership and permissions are preserved.
begin;
drop function if exists app_private.s17_source_events(text,text,uuid,text[],timestamptz,timestamptz),
 app_private.s17_source_coverage(text,text,uuid,text[],timestamptz,timestamptz),
 app_private.s17_native_visible(text,bigint,uuid,uuid,text[]),app_private.s17_single_agency(bigint,timestamptz,text),app_private.s17_request_agency(bigint,bigint,text),
 app_private.s17_protected_source(text,text[]);
drop index if exists lead_routing.s17_routing_agency_time,lead_routing.s17_routing_time,lead_routing.s17_routing_version,
 app_private.s17_marketing_agency_time,app_private.s17_receipt_agency_time,app_private.s17_operations_agency_time,app_private.s17_operations_time,
 lead_routing.s17_meta_request_time,lead_routing.s17_meta_accepted_time,lead_routing.s17_meta_provider_message,
 lead_routing.s17_meta_receipt_time,lead_routing.s17_notice_agency_time;
commit;
