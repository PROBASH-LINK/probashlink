# Per-bucket document cutover

This package renders SQL locally. It opens no connection. Each of the six buckets has a separate deployment decision. The Phase 02 database manifest can proceed independently of these deferred cutovers.

1. Inventory the selected bucket's direct readers, writers, emailed links, notification attachments and historical PDFs. Verify the deployed application accepts the old reference format, authenticates the caller and checks every binding against one agency and its native record before signing. For upload, verify reservation, private-bucket enforcement, immutable names and type/size limits. Keep unresolved parents unavailable to ordinary callers. Preserve their objects and registry rows.
2. Prepare and rehearse a compatible gateway release and application fallback. Record the existing bucket flag and a policy receipt from an authorized catalog connection. Use the same `search_path=pg_catalog` for capture and comparison. Store the policy definitions, grants, object metadata, application revision and expected receipts in the private change record. Confirm no pending raw client is required and that access can be recovered for legitimate callers without opening ambiguous records.
3. Render a candidate for **one named bucket**. Replace the example digest with its reviewed pre-operation receipt. Review and hash the output before seeking approval.

   ```sh
   node scripts/phase01-documents/render.mjs restrict passport_docs "$REVIEWED_POLICY_SHA256" > restrict-passport_docs.sql
   shasum -a 256 restrict-passport_docs.sql
   ```

4. The transaction adds one restrictive policy for ordinary anonymous and authenticated API roles. It denies direct object-row operations on this bucket even when an older permissive policy exists. Other buckets keep their existing predicates. Access through the signing gateway still requires its own session, agency and record checks. The transaction takes a bounded relation lock and locks the selected bucket row. It does not touch object rows, file contents or bucket visibility.
5. After the compatible readers and writers have been deployed and the operator has separate bucket-specific authorization, stage the restriction and check its returned receipt. An approved Storage API or dashboard operation switches this one bucket to private. Until the private flag takes effect, public object URLs can still return bytes. Test an authorized signed read, expired session, revoked/foreign access, upload with a valid parent, historical references and a failed upload. A nonempty bucket needs sufficient protection for its current contents and bindings before any consequential change.
6. Before switching visibility, a separately reviewed cancellation can render `cancel-before-cutover` with the exact post-policy digest. It removes only the policy just introduced and restores prior access. Once the bucket is private the cancellation refuses to run. Keep the restriction and the private flag, pause new writes and return to the verified compatible gateway if acceptance fails. Retain intervening uploads and reservations. Never republish private documents as an automatic recovery action.

Use [policies.sql](policies.sql) for the read-only receipt and [the native authorization handler](../../src/lib/documents/legacy-server.ts) for application prerequisites. No role grant or permission to read an orphaned file follows from the bucket name.
