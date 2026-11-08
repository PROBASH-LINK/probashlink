'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, ChevronDown, CircleHelp, Loader2, LockKeyhole, RefreshCw } from 'lucide-react';
import type { BusinessMemory } from '@/lib/ai-center/business-memory';
import styles from './business-memory.module.css';

const sourceLabels = { jobs: 'চাকরি', faqs: 'প্রশ্নোত্তর', info: 'কোম্পানির তথ্য', instructions: 'নির্দেশিকা' };
const failure = 'ব্যবসার সংরক্ষিত প্রসঙ্গ এখন পড়া যাচ্ছে না। আবার চেষ্টা করুন।';
async function fetchMemory(signal: AbortSignal): Promise<BusinessMemory | null> {
  try {
    const response = await fetch('/api/ai-center/business-memory', { credentials: 'same-origin', cache: 'no-store', signal });
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) throw new Error('মালিকের যাচাইকৃত অ্যাকাউন্ট দিয়ে এই তথ্য দেখুন।');
      throw new Error(failure);
    }
    const body = await response.text();
    if (body.length > 65_000) throw new Error(failure);
    const data = JSON.parse(body) as { memory: BusinessMemory | null };
    if (data.memory === null) return null;
    const memory = data.memory;
    if (!memory || memory.version !== 1 || typeof memory.source !== 'string' || typeof memory.updatedAt !== 'string' || !Number.isFinite(Date.parse(memory.updatedAt)) || !Array.isArray(memory.facts) || memory.facts.length > 40 || !Array.isArray(memory.conflicts) || memory.conflicts.length > 12
      || memory.facts.some(item => !item || typeof item.id !== 'string' || typeof item.topic !== 'string' || typeof item.details !== 'string' || typeof item.source !== 'string')
      || memory.conflicts.some(item => !item || typeof item.id !== 'string' || typeof item.topic !== 'string' || typeof item.question !== 'string' || !Array.isArray(item.sources) || item.sources.length > 8 || item.sources.some(source => !source || !Object.hasOwn(sourceLabels, source.resource) || !Number.isSafeInteger(source.id) || source.id < 1 || typeof source.label !== 'string' || typeof source.excerpt !== 'string'))) throw new Error(failure);
    return memory;
  } catch (error) {
    if (signal.aborted) throw error;
    throw new Error(error instanceof Error && error.message === 'মালিকের যাচাইকৃত অ্যাকাউন্ট দিয়ে এই তথ্য দেখুন।' ? error.message : failure);
  }
}

export default function BusinessMemoryPanel() {
  const [expanded, setExpanded] = useState(false);
  return <details className={styles.panel} onToggle={event => setExpanded(event.currentTarget.open)}>
    <summary className={styles.heading}><span className={styles.icon}><BookOpen size={20} aria-hidden="true"/></span><span><strong>ব্যবসার সংরক্ষিত প্রসঙ্গ</strong><small>মালিকের নিশ্চিত নিয়ম ও সিদ্ধান্ত বাকি থাকা প্রশ্ন</small></span><span className={styles.private}><LockKeyhole size={12} aria-hidden="true"/>শুধু মালিক</span><ChevronDown size={18} className={styles.chevron} aria-hidden="true"/></summary>
    {expanded && <MemoryContent/>}
  </details>;
}

function MemoryContent() {
  const query = useQuery({ queryKey: ['ai-center', 'private-business-memory'], queryFn: ({ signal }) => fetchMemory(signal), retry: false, staleTime: 0, gcTime: 0, refetchOnWindowFocus: false });
  const memory = query.data;
  return <div className={styles.body} aria-busy={query.isFetching}>
    <div className={styles.toolbar}><p><LockKeyhole size={14} aria-hidden="true"/>এগুলো মালিকের কাজের প্রসঙ্গ। এই তালিকা দেখলেই গ্রাহকের উত্তরে প্রকাশ বা কোনো কাজ চালু হয় না।</p><button type="button" onClick={() => void query.refetch()} disabled={query.isFetching} className={styles.refresh}><RefreshCw size={14} className={query.isFetching ? styles.spin : undefined} aria-hidden="true"/>আবার দেখুন</button></div>
    {query.isPending ? <p className={styles.state} role="status"><Loader2 size={18} className={styles.spin} aria-hidden="true"/>সংরক্ষিত তথ্য পড়া হচ্ছে…</p> : query.isError ? <p className={styles.error} role="alert">{query.error.message}</p> : !memory ? <p className={styles.state} role="status">সংরক্ষিত প্রসঙ্গ এখন পাওয়া যাচ্ছে না। এটিকে ফাঁকা ব্যবসার তথ্য বা অনুমোদিত নতুন নিয়ম ধরে নেওয়া হবে না।</p> : <>
      <div className={styles.meta}><span>সর্বশেষ সংরক্ষণ: <time dateTime={memory.updatedAt}>{new Intl.DateTimeFormat('bn-BD', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Dhaka' }).format(new Date(memory.updatedAt))} (ঢাকা)</time></span><span>উৎস: {memory.source}</span></div>
      {memory.conflicts.length > 0 && <section className={styles.questions} aria-label="মালিকের সিদ্ধান্ত প্রয়োজন"><h3><CircleHelp size={18} aria-hidden="true"/>যে প্রশ্নগুলোতে আপনার সিদ্ধান্ত প্রয়োজন</h3><p className={styles.help}>এগুলো নিশ্চিত ব্যবসার নিয়ম হিসেবে ব্যবহার করা হবে না। সঠিক তথ্য ও কোন পুরোনো তথ্য বদলাবে তা মালিককে নির্দিষ্ট করতে হবে।</p><div className={styles.questionList}>{memory.conflicts.map(item => <article key={item.id} className={styles.question}><h4>{item.topic}</h4><p>{item.question}</p>{item.sources.length > 0 && <details className={styles.sources}><summary>যে তথ্যগুলোর মধ্যে সিদ্ধান্ত বাকি</summary><div>{item.sources.map(source => <div key={`${source.resource}-${source.id}`}><strong>{source.label}</strong><small>{sourceLabels[source.resource]} · রেকর্ড #{source.id}</small><p>{source.excerpt}</p></div>)}</div></details>}</article>)}</div></section>}
      <section className={styles.facts} aria-label="নিশ্চিত ব্যবসার প্রসঙ্গ"><h3>নিশ্চিত করে রাখা প্রসঙ্গ</h3>{memory.facts.length ? <div className={styles.factList}>{memory.facts.map(item => <article key={item.id} className={styles.fact}><h4>{item.topic}</h4><p>{item.details}</p><small>উৎস: {item.source}</small></article>)}</div> : <p className={styles.help}>এই সংরক্ষিত তালিকায় এখনও কোনো নিশ্চিত প্রসঙ্গ নেই। উপরের প্রশ্নগুলোর সিদ্ধান্ত বাকি থাকতে পারে।</p>}</section>
      {memory.conflicts.length === 0 && <p className={styles.help}>এই সংরক্ষিত তালিকায় কোনো অমীমাংসিত প্রশ্ন নেই। নতুন তথ্য যোগ করার সময় বর্তমান জ্ঞানের সঙ্গে আলাদা করে তুলনা করা হবে।</p>}
    </>}
  </div>;
}
