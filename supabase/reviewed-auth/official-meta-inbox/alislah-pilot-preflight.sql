-- READ ONLY. Run only in verified Central project qxuxaymcsrjpzjserwzd.
-- This selects a candidate for Owner approval. It grants/enables/sends nothing.
-- Availability is checked exactly as in the currently observed assign_pending
-- staff predicate; agency receiving is reported separately, never assumed.
WITH candidates AS MATERIALIZED (
 SELECT s.id AS staff_id, s.auth_user_id, s.position, p.name,
        lead_routing.marketplace_member_role(s.agency,s.id,s.auth_user_id)='staff' AS official_reply_authorized
 FROM lead_routing.staff s
 JOIN lead_routing.agency a ON a.id=s.agency
 JOIN public.staff_list p ON p.id::text=s.id
 JOIN lead_routing.marketplace_directory_staff() d
   ON (d.agency,d.staff,d.subject)=(s.agency,s.id,s.auth_user_id)
 WHERE s.agency='alislah' AND a.approved
   AND a.connection_verified_until>statement_timestamp()
   AND s.staff_role='Staff' AND s.active AND NOT s.suspended AND NOT s.on_leave
   AND s.available AND s.effective_ads AND s.lead_permission
   AND s.membership_verified_until>statement_timestamp()
   AND (s.duty_until>statement_timestamp() OR
     (s.central_directory_member AND s.availability_source='live_crm'))
   AND (s.allocation_policy_until IS NULL OR s.allocation_policy_until>statement_timestamp())
   AND (s.working_window IS NULL OR s.working_window @> statement_timestamp())
   AND (s.max_open_inquiries IS NULL OR s.max_open_inquiries>(
     SELECT count(*) FROM lead_routing.conversation c
     WHERE c.closed_at IS NULL AND (c.agency,c.staff)=(s.agency,s.id)))
   AND lead_routing.current_staff_can_receive(s.agency,s.id,s.auth_user_id)
   AND EXISTS(SELECT FROM ai_private.customer_chat_eligible(s.agency) e WHERE e->>'id'=s.id)
), candidate AS (
 SELECT * FROM candidates ORDER BY position,staff_id LIMIT 1
)
SELECT jsonb_build_object(
 'observed_at',statement_timestamp(),
 'agency','alislah',
 'candidate_for_approval',(SELECT jsonb_build_object(
   'staff_id',staff_id,'auth_user_id',auth_user_id,'name',name,
   'official_reply_authorized',coalesce(official_reply_authorized,false)) FROM candidate),
 'receiving_enabled',(SELECT receiving FROM lead_routing.agency WHERE id='alislah'),
 'other_receiving_candidates',coalesce((SELECT jsonb_agg(staff_id ORDER BY position,staff_id)
   FROM candidates WHERE staff_id<>(SELECT staff_id FROM candidate)),'[]'::jsonb),
 'single_staff_enable_safe',EXISTS(SELECT FROM candidate) AND (SELECT count(*) FROM candidates)=1,
 'scope','Candidate identity only. Requires explicit Owner approval; no organization resolution, recipient consent, message-window or delivery claim.'
) AS pilot_preflight;