'use client';

import { useState } from 'react';
import { documentCollectionStatus, requiredDocumentKinds } from '@/lib/medical/task';
import type { CollectionDocument, CollectionTask, DocumentKind } from '@/lib/medical/task';
import { documentLabels } from './document-labels';
import styles from './medical.module.css';

const statusLabels = {
  awaiting_confirmation: 'Awaiting order confirmation',
  pending_documents: 'Document collection pending',
  complete: 'Document Collection Task complete',
};

export default function PartnerTask({ task }: { task: CollectionTask }) {
  const [confirmedAt, setConfirmedAt] = useState(task.confirmedAt);
  const [documents, setDocuments] = useState<CollectionDocument[]>([]);
  const [selection, setSelection] = useState<DocumentKind>();
  const available = requiredDocumentKinds.filter(kind => !documents.some(doc => doc.kind === kind));
  const selected = selection && available.includes(selection) ? selection : available[0];
  const status = documentCollectionStatus({ ...task, confirmedAt }, documents);

  function uploadSample() {
    if (!confirmedAt || !selected) return;
    // Fixed local fixtures represent a successful independent review. There is no file or camera input.
    const fixture: CollectionDocument = {
      kind: selected, taskId: task.id, orderId: task.orderId, organizationId: task.organizationId, partnerId: task.partnerId,
      objectRef: task.id + '/' + selected, revision: 1, reviewedRevision: 1, review: 'verified',
      source: selected === 'guided_camera_photo' ? 'guided_camera' : 'upload',
    };
    setDocuments(current => current.some(doc => doc.kind === selected) ? current : [...current, fixture]);
  }

  return <section className={styles.partnerTask} aria-label={'Document collection for ' + task.orderId}>
    <h3>Order {task.orderId}</h3>
    <p>Confirm this order to start its task deadline. Use sample documents to try the workflow. Changes last only in this view.</p>

    <button type="button" className={styles.partnerButton} disabled={!!confirmedAt}
      onClick={() => setConfirmedAt(new Date().toISOString())}>{confirmedAt ? 'Order confirmed' : 'Confirm Order'}</button>

    <fieldset className={styles.upload} disabled={!confirmedAt || !selected}>
      <legend>Upload three mandatory documents</legend>
      <label>Document
        <select value={selected ?? ''} onChange={event => {
          const kind = available.find(item => item === event.target.value);
          if (kind) setSelection(kind);
        }}>
          {available.length === 0 && <option value="">All samples uploaded</option>}
          {available.map(kind => <option key={kind} value={kind}>{documentLabels[kind].en}</option>)}
        </select>
      </label>
      <p>{selected === 'guided_camera_photo' ? 'This sample represents a guided camera capture.' : 'Each sample includes a simulated verification.'}</p>
      <button type="button" className={styles.partnerButton} onClick={uploadSample}>Upload sample</button>
    </fieldset>

    <p role="status" className={styles.taskNotice}>{statusLabels[status]} · {documents.length} of 3 samples verified</p>
    <details className={styles.taskDetails}>
      <summary>View Task Status</summary>
      <ul>{requiredDocumentKinds.map(kind => <li key={kind}>
        <span>{documentLabels[kind].en}</span><strong>{documents.some(doc => doc.kind === kind) ? 'Verified sample' : 'Pending'}</strong>
      </li>)}</ul>
      <p>Medical processing and clinical fitness require separate authorized decisions.</p>
    </details>
  </section>;
}
