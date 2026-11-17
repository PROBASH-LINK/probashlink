'use client';

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowRight, BookOpenCheck, Check, FileImage, FileText, Loader2, Paperclip, Save, Sparkles, X } from 'lucide-react';
import { collections } from '@/lib/ai-center/schema';
import { missingTeachingFields, type TeachingCandidate, type TeachingDraft, type TeachingPreparation, type TeachingReview, type TeachingConflict, type TeachingTarget } from '@/lib/ai-center/teaching-validation';
import { TEACHING_UPLOAD_ACCEPT, TEACHING_UPLOAD_MAX_BYTES, TEACHING_UPLOAD_MAX_PDF_PAGES, type TeachingUploadExtraction } from '@/lib/ai-center/teaching-upload';
import styles from './teaching.module.css';

const labels: Record<string, string> = { job_title: 'চাকরির নাম', country: 'দেশ', salary: 'বেতন ও মুদ্রা', duty_hours: 'কাজের সময়', benefit: 'সুবিধা', requirements: 'শর্ত ও যোগ্যতা', cost: 'প্রসেসিং খরচ ও মুদ্রা', question: 'গ্রাহকের প্রশ্ন', answer: 'অনুমোদনের জন্য উত্তর', topic: 'বিষয়', details: 'বিস্তারিত তথ্য' };
const resourceLabels = { jobs: 'চাকরির তথ্য', faqs: 'প্রশ্ন ও উত্তর', info: 'কোম্পানির তথ্য' };
const editorLinks = { jobs: 'ai-jobs', faqs: 'ai-faqs', info: 'ai-info' };
const errors: Record<string, string> = {
  AI_OWNER_REQUIRED: 'যাচাইকৃত মালিকের অ্যাকাউন্ট দিয়ে এই তথ্য পরিচালনা করুন।',
  SIGN_IN_REQUIRED: 'সেশন শেষ হয়েছে। আবার লগইন করুন।',
  AI_KEY_REQUIRED: 'Connect AI-তে provider key সেট করা প্রয়োজন।',
  AI_MODEL_REQUIRED: 'Connect AI-তে একটি উপলব্ধ model নির্বাচন করুন।',
  AI_CREDENTIAL_OR_MODEL_REJECTED: 'AI সংযোগ বা model গ্রহণ করেনি। Connect AI থেকে যাচাই করুন।',
  AI_RATE_LIMITED: 'AI এখন ব্যস্ত। কিছুক্ষণ পরে আবার চেষ্টা করুন।',
  AI_COLLECTION_LIMIT: 'বর্তমান জ্ঞানের তালিকা যাচাই করার সীমা ছাড়িয়েছে। বিদ্যমান সম্পাদক ব্যবহার করুন।',
  TEACHING_PUBLIC_FACTS_ONLY: 'এই সংস্করণে শুধু গ্রাহককে জানানোর উপযোগী চাকরি, প্রশ্নোত্তর ও কোম্পানির তথ্য সংরক্ষণ করা যায়।',
  TEACHING_QUESTIONS_REMAIN: 'অমীমাংসিত প্রশ্নগুলোর উত্তর যোগ করে আবার খসড়া তৈরি করুন।',
  TEACHING_SELECT_EXISTING: 'একই নাম বা প্রশ্নের তথ্য আগে থেকেই আছে। নিচে নির্দিষ্ট রেকর্ড নির্বাচন করে পরীক্ষা করুন।',
  TEACHING_CONFLICTS_REMAIN: 'আগের তথ্যের সঙ্গে বিরোধ আছে। নিচের প্রশ্নগুলো মিলিয়ে খসড়া সংশোধন করুন অথবা যে একই রেকর্ডটি বদলাবেন সেটি স্পষ্ট করে নির্বাচন করুন।',
  TEACHING_KNOWLEDGE_CHANGED: 'বর্তমান জ্ঞানের তথ্য বদলেছে। আগের অনুমোদন ব্যবহার করা হবে না; আবার তুলনা করে পর্যালোচনা করুন।',
  TEACHING_RECORD_CHANGED: 'নির্বাচিত তথ্য অন্য জায়গা থেকে বদলেছে। বর্তমান মিল পুনরায় দেখে রেকর্ড নির্বাচন করুন।',
  TEACHING_TEST_REQUIRED: 'সম্পাদিত তথ্যের নমুনা উত্তর আবার পরীক্ষা করুন।',
  TEACHING_REVIEW_REQUIRED: 'তথ্য ও গ্রাহকের জন্য উপযোগিতা যাচাই করার ঘরে টিক দিন।',
  TEACHING_DRAFT_INVALID: 'AI একটি নির্ভরযোগ্য খসড়া তৈরি করতে পারেনি। তথ্য সংক্ষিপ্ত ও স্পষ্ট করে আবার চেষ্টা করুন।',
  TEACHING_SAVE_BUSY: 'একটি সংরক্ষণ চলছে। শেষ ফলটি আসা পর্যন্ত অপেক্ষা করুন।',
  TEACHING_SAVE_UNCERTAIN: 'সংরক্ষণের ফল নিশ্চিত করা যায়নি। আবার সংরক্ষণ করার আগে বিদ্যমান জ্ঞানের সম্পাদক খুলে ফল যাচাই করুন।',
  REQUIRED_FIELD: 'চিহ্নিত প্রয়োজনীয় তথ্যগুলো পূরণ করুন।',
  TEACHING_INVALID_INPUT: 'তথ্য বা খসড়ার বিন্যাস গ্রহণ করা যায়নি। ঘরগুলো যাচাই করুন।',
};
class TeachingRequestError extends Error {
  constructor(public code: string, public review: TeachingReview | null = null) { super(errors[code] || 'কাজটি সম্পন্ন হয়নি। তথ্য ও AI সংযোগ যাচাই করে আবার চেষ্টা করুন।'); }
}
async function request<T>(body: unknown): Promise<T> {
  const response = await fetch('/api/ai-center/teaching', { method: 'POST', cache: 'no-store', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await response.json();
  if (!response.ok) throw new TeachingRequestError(typeof data?.error === 'string' ? data.error : 'TEACHING_INVALID_INPUT', readReview(data));
  return data;
}
type TestResult = TeachingReview & { answer: string; supported: boolean; missing: string[]; fingerprint: string };
type SaveResult = { saved: boolean; unchanged: boolean; row: TeachingCandidate; approvalRequired: boolean };
type TeachingAttachment = { file: File; kind: 'text' | 'image' | 'pdf' };
type ExtractedReview = { text: string; reason: 'length' | 'review' };
class FileExtractionError extends Error {}
function readReview(value: unknown): TeachingReview | null {
  if (!value || typeof value !== 'object') return null;
  const data = value as TeachingReview;
  const validVersion = (item: unknown) => typeof item === 'string' && /^[a-f0-9]{64}$/.test(item);
  const bounded = (item: unknown, max: number) => typeof item === 'string' && item.length <= max;
  if (!validVersion(data.snapshotVersion) || !Array.isArray(data.candidates) || data.candidates.length > 1000 || !Array.isArray(data.conflicts) || data.conflicts.length > 50) return null;
  if (data.candidates.some(row => !row || !Number.isSafeInteger(row.id) || row.id < 1 || !validVersion(row.version) || !row.values || typeof row.values !== 'object' || Array.isArray(row.values))) return null;
  if (data.conflicts.some(row => !row || !Object.hasOwn(resourceLabels, row.resource) || !Number.isSafeInteger(row.id) || row.id < 1 || !validVersion(row.version) || !bounded(row.title, 1000) || !bounded(row.existingExcerpt, 10_000) || !bounded(row.proposedExcerpt, 10_000) || !bounded(row.question, 2000))) return null;
  return { candidates: data.candidates, conflicts: data.conflicts, snapshotVersion: data.snapshotVersion };
}
function reviewEvidence(conflicts: TeachingConflict[]) {
  return JSON.stringify(conflicts.map(({ resource, id, version, existingExcerpt, proposedExcerpt }) => ({ resource, id, version, existingExcerpt, proposedExcerpt })).sort((a, b) => `${a.resource}:${a.id}`.localeCompare(`${b.resource}:${b.id}`)));
}
const sizeLabel = (bytes: number) => bytes < 1024 * 1024 ? `${Math.max(1, Math.ceil(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
function attachmentFor(file: File): TeachingAttachment {
  if (!file.size) throw new FileExtractionError('ফাইলটি খালি। পড়ার উপযোগী একটি ফাইল বেছে নিন।');
  if (/\.txt$/i.test(file.name)) {
    if (file.size > 48_000) throw new FileExtractionError('.txt ফাইল ৪৮ KB-এর মধ্যে রাখুন।');
    if (file.type && !['text/plain', 'application/octet-stream'].includes(file.type)) throw new FileExtractionError('পড়ার উপযোগী UTF-8 .txt ফাইল দিন।');
    return { file, kind: 'text' };
  }
  if (file.size > TEACHING_UPLOAD_MAX_BYTES) throw new FileExtractionError(`ছবি ও PDF সর্বোচ্চ ${sizeLabel(TEACHING_UPLOAD_MAX_BYTES)} হতে পারে।`);
  if (/\.pdf$/i.test(file.name) && (!file.type || file.type === 'application/pdf')) return { file, kind: 'pdf' };
  if (/\.(?:jpe?g|png)$/i.test(file.name) && (!file.type || ['image/jpeg', 'image/png'].includes(file.type))) return { file, kind: 'image' };
  throw new FileExtractionError('শুধু JPEG, PNG, PDF অথবা .txt ফাইল বেছে নিন।');
}

export default function TeachingStudio({ onOpenKnowledge }: { onOpenKnowledge?: () => void }) {
  const [text, setText] = useState('');
  const [preparation, setPreparation] = useState<TeachingPreparation | null>(null);
  const [draft, setDraft] = useState<TeachingDraft | null>(null);
  const [candidates, setCandidates] = useState<TeachingCandidate[]>([]);
  const [conflicts, setConflicts] = useState<TeachingConflict[]>([]);
  const [reviewedSnapshot, setReviewedSnapshot] = useState('');
  const [reviewCurrent, setReviewCurrent] = useState(false);
  const [target, setTarget] = useState<TeachingTarget>(null);
  const [clarification, setClarification] = useState('');
  const [question, setQuestion] = useState('');
  const [reviewed, setReviewed] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [test, setTest] = useState<TestResult | null>(null);
  const [saved, setSaved] = useState<SaveResult | null>(null);
  const [uncertain, setUncertain] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [attachment, setAttachment] = useState<TeachingAttachment | null>(null);
  const [fileRead, setFileRead] = useState(false);
  const [fileWarnings, setFileWarnings] = useState<string[]>([]);
  const [filePages, setFilePages] = useState<Pick<TeachingUploadExtraction, 'source' | 'pagesUsed'> | null>(null);
  const [extractedReview, setExtractedReview] = useState<ExtractedReview | null>(null);
  const working = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const extraction = useRef<AbortController | null>(null);
  const selected = candidates.find(row => row.id === target?.id);
  const missing = draft ? missingTeachingFields(draft) : [];
  const blockingConflicts = conflicts.filter(item => !target || item.resource !== draft?.resource || item.id !== target.id || item.version !== target.version);
  const canReview = reviewCurrent && !!reviewedSnapshot && missing.length === 0 && draft?.questions.length === 0 && blockingConflicts.length === 0 && (!candidates.length || !!target);

  useEffect(() => () => { extraction.current?.abort(); extraction.current = null; }, []);

  function invalidate() { setTest(null); setConfirm(false); setReviewed(false); setError(''); setNotice(''); }
  function resetDraft() { setPreparation(null); setDraft(null); setCandidates([]); setConflicts([]); setReviewedSnapshot(''); setReviewCurrent(false); setTarget(null); setClarification(''); setQuestion(''); setSaved(null); setUncertain(false); invalidate(); }
  function applyReview(result: TeachingReview) {
    setCandidates(result.candidates); setConflicts(result.conflicts); setReviewedSnapshot(result.snapshotVersion); setReviewCurrent(true);
    setTarget(previous => previous && result.candidates.some(row => row.id === previous.id && row.version === previous.version) ? previous : null);
    invalidate();
  }
  function handleFailure(err: unknown) {
    if (err instanceof TeachingRequestError) {
      if (err.review) applyReview(err.review);
      else if (['TEACHING_KNOWLEDGE_CHANGED', 'TEACHING_RECORD_CHANGED', 'TEACHING_CONFLICTS_REMAIN'].includes(err.code)) { setReviewCurrent(false); invalidate(); }
    }
    setError(err instanceof Error ? err.message : 'কাজটি সম্পন্ন হয়নি।');
  }
  function cancelExtraction() {
    if (!extraction.current) return;
    extraction.current.abort(); extraction.current = null; working.current = false; setBusy('');
  }
  function removeAttachment() {
    cancelExtraction(); setAttachment(null); setFileRead(false); setFileWarnings([]); setFilePages(null); setExtractedReview(null); setError(''); setNotice('');
  }
  function editSource(value: string) {
    cancelExtraction(); setText(value); resetDraft();
  }
  async function task(name: string, fn: () => Promise<void>) {
    if (working.current) return;
    working.current = true; setBusy(name); setError(''); setNotice('');
    try { await fn(); } catch (err) { handleFailure(err); }
    finally { working.current = false; setBusy(''); }
  }
  async function prepare(e?: FormEvent, withClarification = false) {
    e?.preventDefault();
    const input = withClarification && preparation ? `${preparation.original}\n\nআমার স্পষ্টীকরণ:\n${clarification}` : text;
    if (input.length > 12_000) { setError('তথ্য ১২,০০০ অক্ষরের মধ্যে রাখুন।'); return; }
    await task('prepare', async () => {
      const result = await request<TeachingPreparation>({ operation: 'prepare', text: input });
      const comparison = readReview(result);
      if (result.draft && !comparison) throw new TeachingRequestError('TEACHING_DRAFT_INVALID');
      resetDraft(); setText(input); setPreparation(result); setDraft(result.draft || null);
      if (comparison) applyReview(comparison);
      if (result.draft) setQuestion(result.draft.resource === 'jobs' ? `${result.draft.values.job_title || 'এই চাকরি'} সম্পর্কে জানতে চাই।` : result.draft.resource === 'faqs' ? String(result.draft.values.question || '') : `${result.draft.values.topic || 'এই বিষয়'} সম্পর্কে বলুন।`);
    });
  }
  function editField(key: string, value: string | boolean) {
    if (!draft) return;
    setDraft({ ...draft, values: { ...draft.values, [key]: value } }); setReviewCurrent(false); invalidate();
  }
  function chooseExisting(row: TeachingCandidate) {
    if (!draft) return;
    // Preserve fields the extracted note did not mention. The full replacement is
    // visible/editable below; selecting a match never writes it.
    const extracted = Object.fromEntries(Object.entries(draft.values).filter(([key, value]) => key !== 'is_active' && typeof value === 'string' && value.trim()));
    setDraft({ ...draft, values: { ...row.values, ...extracted } }); setTarget({ id: row.id, version: row.version }); setReviewCurrent(false); invalidate();
  }
  async function inspect() {
    if (!draft) return;
    await task('review', async () => {
      setReviewCurrent(false); invalidate();
      const result = readReview(await request<TeachingReview>({ operation: 'review', draft }));
      if (!result) throw new TeachingRequestError('TEACHING_DRAFT_INVALID');
      const selectionChanged = !!target && !result.candidates.some(row => row.id === target.id && row.version === target.version);
      applyReview(result); setNotice(`${selectionChanged ? 'আগের নির্বাচিত রেকর্ডের বর্তমান মিল বদলেছে; সেই নির্বাচন বাতিল হয়েছে। নতুন করে গন্তব্য যাচাই করুন। ' : ''}${result.conflicts.length ? 'পুরোনো ও নতুন তথ্য পাশাপাশি দেখুন। বিরোধের সিদ্ধান্ত নিয়ে তারপর আবার পর্যালোচনার ঘরে টিক দিন।' : result.candidates.length ? 'বর্তমান মিল দেখা হয়েছে। যে রেকর্ডটি বদলাবেন সেটি নির্বাচন করে তথ্য যাচাই করুন।' : 'বর্তমান তুলনায় বিরোধ বা একই তথ্যের মিল পাওয়া যায়নি। খসড়া যাচাই করে পর্যালোচনার ঘরে টিক দিন।'}`);
    });
  }
  async function runTest(e: FormEvent) {
    e.preventDefault(); if (!draft || !reviewed || !canReview) return;
    await task('test', async () => {
      const result = await request<TestResult>({ operation: 'test', draft, target, question, reviewed, reviewedSnapshot });
      const comparison = readReview(result);
      if (!comparison) throw new TeachingRequestError('TEACHING_DRAFT_INVALID');
      if (comparison.snapshotVersion !== reviewedSnapshot || reviewEvidence(comparison.conflicts) !== reviewEvidence(conflicts)) {
        applyReview(comparison); setNotice('তুলনার তথ্য বদলেছে। নতুন পুরোনো তথ্য আবার দেখে পর্যালোচনা নিশ্চিত করুন; আগের পরীক্ষা ব্যবহার করা হয়নি।'); return;
      }
      setTest(result); setConfirm(false);
    });
  }
  async function save() {
    if (!draft || !test?.supported || !confirm || saved || uncertain || !reviewed || !canReview || test.snapshotVersion !== reviewedSnapshot) return;
    await task('save', async () => {
      try {
        const result = await request<SaveResult>({ operation: 'save', draft, target, reviewed, reviewedSnapshot, testedFingerprint: test.fingerprint });
        setSaved(result);
      } catch (err) {
        if (!(err instanceof TeachingRequestError) || ['TEACHING_SAVE_UNCERTAIN', 'SERVICE_UNAVAILABLE'].includes(err.code)) setUncertain(true);
        throw err;
      }
    });
  }
  function selectFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; e.target.value = '';
    if (!file) return;
    removeAttachment();
    try {
      setAttachment(attachmentFor(file));
    } catch (err) { setError(err instanceof FileExtractionError ? err.message : 'ফাইলটি যোগ করা যায়নি। আবার বেছে নিন।'); }
  }
  async function readAttachment() {
    if (!attachment || working.current) return;
    const controller = new AbortController(); extraction.current = controller;
    const selectedFile = attachment; const originalText = text;
    working.current = true; setBusy('extract'); setError(''); setNotice(''); setExtractedReview(null); setFileWarnings([]); setFilePages(null);
    const timeout = window.setTimeout(() => {
      if (extraction.current !== controller) return;
      controller.abort(); extraction.current = null; working.current = false; setBusy('');
      setError('ফাইল পড়ার উত্তর সময়মতো আসেনি। ফাইলটি রেখে দেওয়া হয়েছে; পরে আবার চেষ্টা করুন।');
    }, 60_000);
    try {
      let content: string; let warnings: string[] = []; let needsReview = false;
      if (selectedFile.kind === 'text') {
        content = await selectedFile.file.text();
        if (!content.trim() || content.length > 12_000 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffd]/.test(content)) throw new FileExtractionError('পড়ার উপযোগী UTF-8 .txt ফাইল দিন, সর্বোচ্চ ১২,০০০ অক্ষর।');
      } else {
        const form = new FormData(); form.append('file', selectedFile.file);
        const response = await fetch('/api/ai-center/teaching/upload', { method: 'POST', credentials: 'same-origin', cache: 'no-store', body: form, signal: controller.signal });
        const result = await response.json();
        if (!response.ok) throw new FileExtractionError(typeof result.message === 'string' && result.message.length <= 600 ? result.message : 'ফাইলের তথ্য পড়া যায়নি। ধরন, আকার ও AI সংযোগ যাচাই করুন।');
        const data = result as TeachingUploadExtraction;
        const source = data?.source;
        if (!data || !['ready', 'needs_review', 'blocked', 'unreadable'].includes(data.status) || typeof data.text !== 'string' || data.text.length > 12_000 || !Array.isArray(data.warnings) || data.warnings.length > 8 || data.warnings.some(value => typeof value !== 'string' || value.length > 600)
          || !source || typeof source.name !== 'string' || !source.name.trim() || source.name.length > 160 || /[\u0000-\u001f\u007f]/.test(source.name) || !['application/pdf', 'image/jpeg', 'image/png'].includes(source.mimeType)
          || !Number.isInteger(source.pageCount) || source.pageCount < 1 || source.pageCount > TEACHING_UPLOAD_MAX_PDF_PAGES || (source.mimeType !== 'application/pdf' && source.pageCount !== 1)
          || !Array.isArray(data.pagesUsed) || data.pagesUsed.length > source.pageCount || new Set(data.pagesUsed).size !== data.pagesUsed.length || data.pagesUsed.some(page => !Number.isInteger(page) || page < 1 || page > source.pageCount)) throw new FileExtractionError('AI-এর ফাইল পড়ার উত্তর গ্রহণ করা যায়নি। আবার চেষ্টা করুন।');
        if (extraction.current !== controller) return;
        setFilePages({ source, pagesUsed: [...data.pagesUsed].sort((a, b) => a - b) });
        warnings = data.warnings;
        if (data.status === 'blocked' || data.status === 'unreadable') {
          setFileWarnings(warnings); setFileRead(false);
          setError(data.status === 'blocked' ? 'এই ফাইল থেকে প্রকাশযোগ্য ব্যবসার তথ্য নেওয়া হয়নি। সতর্কতাগুলো দেখে উপযুক্ত ফাইল দিন।' : 'এই ফাইলের লেখা নির্ভরযোগ্যভাবে পড়া যায়নি। পরিষ্কার ছবি বা পাঠযোগ্য PDF দিন।');
          return;
        }
        content = data.text; needsReview = data.status === 'needs_review';
        if (!content.trim()) throw new FileExtractionError('ফাইল থেকে ব্যবহারযোগ্য লেখা পাওয়া যায়নি। পরিষ্কার ফাইল দিয়ে আবার চেষ্টা করুন।');
      }
      // Editing/removing/replacing the source invalidates this response, even if
      // a provider has already finished processing an aborted browser request.
      if (extraction.current !== controller) return;
      const combined = [originalText.trim(), content.trim()].filter(Boolean).join('\n\n');
      setFileRead(true); setFileWarnings(warnings);
      if (needsReview || combined.length > 12_000) {
        setExtractedReview({ text: content.trim(), reason: needsReview ? 'review' : 'length' });
        setNotice('ফাইলের লেখা নিচে আলাদা করে দেখানো হয়েছে। যাচাই করে প্রয়োজনীয় অংশ ব্যবহার করুন।');
      } else {
        resetDraft(); setText(combined); setNotice('ফাইলের লেখা যোগ হয়েছে। তথ্য ও সংখ্যাগুলো দেখে তারপর খসড়া তৈরি করুন।');
      }
    } catch (err) {
      if (extraction.current === controller) setError(err instanceof FileExtractionError ? err.message : 'সংযোগের কারণে ফাইল পড়া শেষ হয়নি। আবার চেষ্টা করুন।');
    } finally {
      window.clearTimeout(timeout);
      if (extraction.current === controller) { extraction.current = null; working.current = false; setBusy(''); }
    }
  }
  function applyExtractedText(replace: boolean) {
    if (!extractedReview || !extractedReview.text.trim()) return;
    const next = replace ? extractedReview.text.trim() : [text.trim(), extractedReview.text.trim()].filter(Boolean).join('\n\n');
    if (next.length > 12_000) { setError('মোট লেখা ১২,০০০ অক্ষরের বেশি। ফাইল থেকে প্রয়োজনীয় অংশ ছোট করে রাখুন।'); return; }
    resetDraft(); setText(next); setExtractedReview(null); setNotice('পর্যালোচনা করা লেখা প্রস্তুত। এবার খসড়া তৈরি করতে পারেন।');
  }
  return <section className={styles.studio} aria-label="ব্যবসা শেখান">
    <div className={styles.intro}><div className={styles.icon}><BookOpenCheck size={23}/></div><div><span className={styles.eyebrow}>BUSINESS TEACHING STUDIO</span><h2>আপনার ভাষায় ব্যবসা শেখান</h2><p>তথ্য লিখুন, খসড়া ঠিক করুন, নমুনা উত্তর দেখে সংরক্ষণ করুন।</p></div></div>
    <ol className={styles.steps} aria-label="শেখানোর ধাপ"><li data-active={!draft}><span>১</span> তথ্য দিন</li><li data-active={!!draft && !test?.supported}><span>২</span> যাচাই ও পরীক্ষা</li><li data-active={!!test?.supported}><span>৩</span> সংরক্ষণ</li></ol>
    {error && <p className={styles.error} role="alert">{error}</p>}{notice && <p className={styles.notice} role="status">{notice}</p>}
    {!saved && <form className={styles.card} onSubmit={prepare}>
      <div className={styles.cardHeading}><h3>কী শেখাতে চান?</h3><span>একবারে একটি বিষয়</span></div>
      <label htmlFor="teaching-source" className={styles.srOnly}>ব্যবসার তথ্য</label>
      <textarea id="teaching-source" value={text} maxLength={12_000} rows={5} disabled={!!busy && busy !== 'extract'} onChange={e => editSource(e.target.value)} placeholder="যেমন: আমাদের অফিস খোলা থাকে শনিবার থেকে বৃহস্পতিবার, সকাল ১০টা থেকে সন্ধ্যা ৬টা। শুক্রবার বন্ধ।" required/>
      <div className={styles.inputFooter}><div><input ref={fileRef} type="file" tabIndex={-1} accept={`${TEACHING_UPLOAD_ACCEPT},.txt,text/plain`} aria-label="ব্যবসার তথ্যের ছবি, PDF বা টেক্সট ফাইল" className={styles.srOnly} onChange={selectFile}/><button type="button" className={styles.textButton} onClick={() => fileRef.current?.click()} disabled={!!busy && busy !== 'extract'}><Paperclip size={15}/> {attachment ? 'অন্য ফাইল বেছে নিন' : 'ছবি / PDF / Text যোগ করুন'}</button><small>{text.length.toLocaleString('bn-BD')} / ১২,০০০ অক্ষর</small></div><button className={styles.primary} disabled={!!busy || !text.trim()}>{busy === 'prepare' ? <Loader2 size={16} className={styles.spin}/> : <Sparkles size={16}/>} খসড়া তৈরি করুন</button></div>
      {attachment && <div className={styles.attachment} aria-busy={busy === 'extract'}><div className={styles.attachmentTop}><div className={styles.fileIcon}>{attachment.kind === 'image' ? <FileImage size={22} aria-hidden="true"/> : <FileText size={22} aria-hidden="true"/>}</div><div className={styles.fileIdentity}><strong>{attachment.file.name}</strong><span>{attachment.kind === 'text' ? 'TEXT' : attachment.kind === 'pdf' ? 'PDF' : /\.png$/i.test(attachment.file.name) ? 'PNG' : 'JPEG'} · {sizeLabel(attachment.file.size)}{fileRead && <small><Check size={12} aria-hidden="true"/> লেখা পাওয়া গেছে</small>}</span></div><button type="button" className={styles.removeFile} aria-label="ফাইল সরান" title="ফাইল সরান" onClick={removeAttachment} disabled={!!busy && busy !== 'extract'}><X size={17}/></button></div>{filePages && <div className={styles.filePages}><span>মোট {filePages.source.pageCount.toLocaleString('bn-BD')} পৃষ্ঠা</span><span>AI-উল্লেখিত পৃষ্ঠা: {filePages.pagesUsed.length ? filePages.pagesUsed.map(page => page.toLocaleString('bn-BD')).join(', ') : 'কোনোটিই নয়'}</span><small>পৃষ্ঠা উল্লেখ সব তথ্য নির্ভুলভাবে পড়ার প্রমাণ নয়। মূল ফাইল মিলিয়ে নিন।</small></div>}<div className={styles.attachmentBottom}><p>{attachment.kind === 'text' ? 'এই ধাপে Text ফাইল আপনার ব্রাউজারেই পড়া হবে।' : 'পড়ার বোতাম চাপলে এই ফাইল configured AI provider (OpenAI)-তে পাঠানো হবে। শুধু প্রকাশযোগ্য ব্যবসার তথ্য দিন।'}</p><div>{busy === 'extract' ? <><span className={styles.reading} role="status"><Loader2 size={15} className={styles.spin} aria-hidden="true"/> ফাইল পড়া হচ্ছে…</span><button type="button" className={styles.textButton} onClick={cancelExtraction}>অপেক্ষা বন্ধ করুন</button></> : <button type="button" className={styles.secondary} onClick={readAttachment} disabled={!!busy || fileRead}><Sparkles size={15} aria-hidden="true"/>{fileRead ? 'ফাইল পড়া হয়েছে' : 'ফাইল পড়ে তথ্য নিন'}</button>}</div></div></div>}
      {!!fileWarnings.length && <div className={styles.fileWarnings} role="status"><strong>ফাইলের লেখা যাচাই করুন</strong><ul>{fileWarnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul></div>}
      {extractedReview && <div className={styles.extractedReview}><div className={styles.cardHeading}><h3>ফাইল থেকে পাওয়া লেখা</h3><button type="button" className={styles.textButton} onClick={() => setExtractedReview(null)} disabled={!!busy}>এই অংশ বাদ দিন</button></div><p>{extractedReview.reason === 'length' ? 'বর্তমান লেখাসহ ১২,০০০ অক্ষরের সীমা ছাড়াচ্ছে। প্রয়োজনীয় অংশ ছোট করুন বা এই লেখা দিয়ে মূল লেখা বদলান।' : 'কিছু তথ্য স্পষ্ট নয়। নিচের লেখা ও সতর্কতা মিলিয়ে সংশোধন করে ব্যবহার করুন।'}</p><label htmlFor="teaching-extracted" className={styles.srOnly}>ফাইল থেকে পাওয়া সম্পাদনাযোগ্য লেখা</label><textarea id="teaching-extracted" rows={6} value={extractedReview.text} maxLength={12_000} disabled={!!busy} onChange={e => setExtractedReview({ ...extractedReview, text: e.target.value })}/><div className={styles.extractedActions}><button type="button" className={styles.secondary} disabled={!!busy || !extractedReview.text.trim()} onClick={() => applyExtractedText(false)}>যাচাই করা লেখা যোগ করুন</button>{text.trim() && <button type="button" className={styles.textButton} disabled={!!busy || !extractedReview.text.trim()} onClick={() => applyExtractedText(true)}>এই লেখা দিয়ে মূল লেখা বদলান</button>}</div></div>}
      {!attachment && <p className={styles.providerNote}>ছবি/PDF পড়ার বোতাম চাপলে ফাইলটি <strong>configured AI provider (OpenAI)</strong>-তে পাঠানো হবে। বেছে নিলেই পাঠানো হয় না।</p>}
      <p className={styles.help}>JPEG, PNG বা PDF: সর্বোচ্চ {sizeLabel(TEACHING_UPLOAD_MAX_BYTES)}; PDF সর্বোচ্চ {TEACHING_UPLOAD_MAX_PDF_PAGES} পৃষ্ঠা। Text: ৪৮ KB। চাকরি, প্রশ্নোত্তর ও কোম্পানির প্রকাশযোগ্য তথ্য দিন; পরিচয়পত্র, ব্যক্তিগত তথ্য, পাসওয়ার্ড বা অভ্যন্তরীণ কাজের নিয়ম নয়।</p>
    </form>}
    {preparation?.deferred && <div className={styles.notice}><strong>এই তথ্য এখন সংরক্ষণ করা হবে না</strong><p>{preparation.reason}</p><p>অভ্যন্তরীণ SOP ও স্বয়ংক্রিয় কাজের নিয়মের আলাদা ব্যবস্থাপনা পরবর্তী ধাপে যুক্ত হবে।</p></div>}
    {draft && !saved && <>
      <div className={styles.reviewGrid}>
        <section className={styles.card}><div className={styles.cardHeading}><h3>খসড়া: {resourceLabels[draft.resource]}</h3><span>এখনও সংরক্ষিত নয়</span></div><p className={styles.summary}>{draft.summary}</p>
          <div className={styles.fields}>{Object.entries(collections[draft.resource].fields).map(([key, max]) => <label key={key}>{labels[key]}{(collections[draft.resource].required as readonly string[]).includes(key) && <span className={styles.required}> *</span>}{max > 300 ? <textarea rows={key === 'answer' || key === 'details' ? 5 : 3} value={String(draft.values[key] || '')} maxLength={max} disabled={!!busy} onChange={e => editField(key, e.target.value)}/> : <input value={String(draft.values[key] || '')} maxLength={max} disabled={!!busy} onChange={e => editField(key, e.target.value)}/>}</label>)}</div>
          {draft.resource === 'jobs' && <label className={styles.check}><input type="checkbox" checked={draft.values.is_active === true} disabled={!!busy} onChange={e => editField('is_active', e.target.checked)}/> চাকরিটি সক্রিয় তালিকায় রাখুন</label>}
          {missing.length > 0 && <p className={styles.warning}>প্রয়োজনীয় তথ্য বাকি: {missing.map(key => labels[key]).join(', ')}</p>}
        </section>
        <aside className={styles.side}>
          <section className={styles.card}><h3>আপনার দেওয়া তথ্য</h3><p className={styles.original}>{preparation?.original}</p><p className={styles.help}>উৎস ও কার্যকর হওয়ার তারিখ থাকলে উপরের বিবরণে স্পষ্ট করে রাখুন। তারিখ অনুযায়ী স্বয়ংক্রিয় প্রকাশ বা মেয়াদ শেষ করার ব্যবস্থা নেই।</p></section>
          {!!draft.assumptions.length && <section className={styles.card}><h3>AI-এর বোঝাপড়া যাচাই করুন</h3><ul>{draft.assumptions.map((item, i) => <li key={i}>{item}</li>)}</ul></section>}
          {!!draft.questions.length && <section className={`${styles.card} ${styles.attention}`}><h3>স্পষ্ট করা প্রয়োজন</h3><ul>{draft.questions.map((item, i) => <li key={i}>{item}</li>)}</ul><label>আপনার উত্তর<textarea rows={3} value={clarification} maxLength={4000} disabled={!!busy} onChange={e => setClarification(e.target.value)} placeholder="বাকি তথ্য ও সংশোধন এখানে লিখুন"/></label><button type="button" className={styles.secondary} disabled={!!busy || !clarification.trim()} onClick={() => void prepare(undefined, true)}>উত্তর যোগ করে খসড়া তৈরি করুন</button></section>}
        </aside>
      </div>
      <section className={styles.card} aria-labelledby="teaching-comparison-title"><div className={styles.cardHeading}><div><h3 id="teaching-comparison-title">আগের ও নতুন তথ্যের তুলনা</h3><p className={styles.help}>নাম ও তথ্যের অর্থ মিলিয়ে সম্ভাব্য বিরোধ দেখা হয়। সব বিরোধ শনাক্ত হওয়ার নিশ্চয়তা নেই; মূল তথ্যও মিলিয়ে দেখুন।</p></div><button type="button" className={styles.secondary} disabled={!!busy} onClick={inspect}>{busy === 'review' && <Loader2 size={15} className={styles.spin}/>}আবার তুলনা করুন</button></div>
        {!reviewCurrent && <p className={styles.warning} role="status">খসড়া বা নির্বাচিত রেকর্ড বদলেছে। নিচের আগের তুলনা এখনও দেখানো হচ্ছে; পরীক্ষা করার আগে আবার তুলনা করুন।</p>}
        {conflicts.length > 0 && <div className={styles.conflicts}>{conflicts.map(item => {
          const replacesSelected = item.resource === draft.resource && target?.id === item.id && target.version === item.version;
          return <article key={`${item.resource}-${item.id}`} className={styles.conflict}>
            <div className={styles.conflictHeader}><div><small>{resourceLabels[item.resource]} · রেকর্ড #{item.id}</small><h4>{item.title}</h4></div><span data-selected={replacesSelected}>{replacesSelected ? 'নির্বাচিত পরিবর্তন' : 'সিদ্ধান্ত বাকি'}</span></div>
            <div className={styles.conflictComparison}><div><strong>আগের সংরক্ষিত তথ্য</strong><p>{item.existingExcerpt}</p></div><div><strong>নতুন প্রস্তাবিত তথ্য</strong><p>{item.proposedExcerpt}</p></div></div>
            <p className={styles.conflictQuestion}><strong>আপনার সিদ্ধান্ত প্রয়োজন</strong>{item.question}</p>
            <p className={styles.help}>{replacesSelected ? 'এই রেকর্ড বদলানোর সিদ্ধান্তটি নিচের পরিবর্তনে মিলিয়ে দেখুন। পর্যালোচনা ও পরীক্ষার পরে আলাদা নিশ্চিতকরণ ছাড়া সংরক্ষণ হবে না।' : item.resource === draft.resource ? 'উপরের খসড়া সংশোধন করুন, অথবা নিচে এই রেকর্ডটি স্পষ্ট করে নির্বাচন করে পরিবর্তন পর্যালোচনা করুন।' : 'এটি অন্য বিভাগের রেকর্ডের সঙ্গে বিরোধ। নতুন খসড়া সংশোধন করে আবার তুলনা করুন; এই পৃষ্ঠা ওই রেকর্ড স্বয়ংক্রিয়ভাবে বদলাবে না।'}</p>
            <Link className={styles.link} href={`/admin/ai/${editorLinks[item.resource]}?company=alislah`}>এই বিভাগের সংরক্ষিত তথ্য দেখুন <ArrowRight size={14}/></Link>
          </article>;
        })}</div>}
        {reviewCurrent && blockingConflicts.length > 0 && <p className={styles.warning}>নির্বাচিত একই রেকর্ড ছাড়া অন্য বিরোধ এখনও বাকি আছে। এগুলো সমাধান না হওয়া পর্যন্ত পরীক্ষা ও সংরক্ষণ বন্ধ থাকবে।</p>}
        <h4 className={styles.targetHeading}>কোন রেকর্ডে এই তথ্য রাখবেন?</h4>
        {candidates.length ? <div className={styles.matches}>{candidates.map(row => <label key={row.id} className={styles.match} data-selected={target?.id === row.id}><input type="radio" name="teaching-target" disabled={!!busy} checked={target?.id === row.id} onChange={() => chooseExisting(row)}/><span><strong>রেকর্ড #{row.id} · {String(row.values.job_title || row.values.question || row.values.topic)}</strong><small>{String(row.values.country || row.values.answer || row.values.details).slice(0, 200)}</small></span></label>)}</div> : <p className={styles.help}>{reviewCurrent ? 'বর্তমান তুলনায় বদলানোর মতো একই বিভাগের রেকর্ড পাওয়া যায়নি। বিরোধ না থাকলে পর্যালোচনার পরে নতুন তথ্য হিসেবে রাখা যাবে।' : 'বর্তমান তুলনা সম্পন্ন হলে সম্ভাব্য রেকর্ড এখানে দেখানো হবে।'}</p>}
        {selected && <details className={styles.changes} open><summary>নির্বাচিত রেকর্ডে যা বদলাবে</summary><div>{Object.keys(collections[draft.resource].fields).filter(key => String(selected.values[key] || '') !== String(draft.values[key] || '')).map(key => <p key={key}><strong>{labels[key]}</strong><span>আগে: {String(selected.values[key] || 'ফাঁকা')}</span><span>পরে: {String(draft.values[key] || 'ফাঁকা')}</span></p>)}{draft.resource === 'jobs' && selected.values.is_active !== draft.values.is_active && <p><strong>সক্রিয় অবস্থা</strong><span>{selected.values.is_active ? 'সক্রিয়' : 'নিষ্ক্রিয়'} → {draft.values.is_active ? 'সক্রিয়' : 'নিষ্ক্রিয়'}</span></p>}</div></details>}
      </section>
      <section className={styles.card}><h3>নমুনা উত্তর পরীক্ষা করুন</h3><label className={styles.check}><input type="checkbox" checked={reviewed} disabled={!!busy || !canReview} onChange={e => { setReviewed(e.target.checked); setTest(null); setConfirm(false); }}/> পুরোনো ও নতুন তথ্য এবং নির্বাচিত পরিবর্তন মিলিয়ে দেখেছি। খসড়ার তথ্য সঠিক, অনুমানগুলো যাচাই করেছি এবং এগুলো গ্রাহককে জানানো যাবে।</label><form onSubmit={runTest}><label>গ্রাহক কী প্রশ্ন করতে পারেন?<textarea rows={2} value={question} maxLength={2000} disabled={!!busy} onChange={e => { setQuestion(e.target.value); setTest(null); setConfirm(false); }} required/></label><button className={styles.secondary} disabled={!!busy || !reviewed || !question.trim() || !canReview}>{busy === 'test' ? <Loader2 size={16} className={styles.spin}/> : <Sparkles size={16}/>} নমুনা উত্তর দেখুন</button></form>
        {test && <div className={styles.answer}><span>শুধু এই খসড়ার নমুনা · গ্রাহককে পাঠানো হয়নি</span><p>{test.answer}</p>{!test.supported && <div className={styles.warning}><strong>এই প্রশ্নের প্রয়োজনীয় তথ্য খসড়ায় নেই।</strong>{test.missing.map((item, i) => <p key={i}>{item}</p>)}<p>খসড়া পূর্ণ করুন অথবা এই তথ্য থেকে উত্তর দেওয়া যায় এমন প্রশ্ন দিয়ে আবার পরীক্ষা করুন।</p></div>}</div>}
        {test?.supported && <div className={styles.saveArea}><label className={styles.check}><input type="checkbox" checked={confirm} disabled={!!busy || uncertain} onChange={e => setConfirm(e.target.checked)}/> নমুনা উত্তর দেখেছি। {target ? `রেকর্ড #${target.id}-এর এই পরিবর্তন` : 'এই তথ্য'} সংরক্ষণ করতে চাই।</label><button type="button" className={styles.primary} disabled={!!busy || !confirm || uncertain || !reviewed || !canReview} onClick={save}>{busy === 'save' ? <Loader2 size={16} className={styles.spin}/> : <Save size={16}/>} নিশ্চিত করে সংরক্ষণ করুন</button></div>}
        <p className={styles.help}>সংরক্ষণের পরে গ্রাহকের auto-reply-তে ব্যবহার করতে বিদ্যমান Knowledge approval ধাপ প্রয়োজন। এই পৃষ্ঠা পুরো জ্ঞানের তালিকা অনুমোদন করে না।</p>
        {uncertain && <Link className={styles.link} href={`/admin/ai/${editorLinks[draft.resource]}?company=alislah`}>বর্তমান জ্ঞানে ফল যাচাই করুন <ArrowRight size={15}/></Link>}
      </section>
    </>}
    {saved && draft && <section className={`${styles.card} ${styles.success}`} role="status"><div className={styles.successIcon}><Check size={25}/></div><h3>{saved.unchanged ? 'একই তথ্য আগে থেকেই সংরক্ষিত আছে' : 'তথ্য সংরক্ষিত হয়েছে'}</h3><p>{resourceLabels[draft.resource]} · রেকর্ড #{saved.row.id}</p><p>গ্রাহকের auto-reply-তে নতুন তথ্য ব্যবহারের আগে Knowledge approval যাচাই করুন। কোনো গ্রাহককে মেসেজ পাঠানো হয়নি।</p><div className={styles.actions}>{onOpenKnowledge && <button type="button" className={styles.primary} onClick={onOpenKnowledge}>Knowledge approval খুলুন <ArrowRight size={15}/></button>}<Link className={styles.secondary} href={`/admin/ai/${editorLinks[draft.resource]}?company=alislah`}>সংরক্ষিত তথ্য দেখুন</Link><button type="button" className={styles.textButton} onClick={() => { resetDraft(); removeAttachment(); setText(''); }}>আরেকটি বিষয় শেখান</button></div></section>}
  </section>;
}
