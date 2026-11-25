'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { CustomerDraft, CustomerOrderInput, CustomerOrderView, PaymentChoice, SupportCategory } from '@/lib/medical/customer-order';
import Landing from './Landing';
import OrderForm from './OrderForm';
import { Orders, Support } from './OrderActivity';
import { customerRequest, PortalError, readView, type Contact, type Location, type Offer, type Session, type SupportView, type View } from './portal-api';
import styles from './customer.module.css';

function blankDraft(version: string): CustomerDraft {
  return { step: 1, name: '', mobile: '', division: '', district: '', locality: '', service: null, paymentChoice: 'pay_later',
    termsAccepted: false, priceVersion: version, idempotencyKey: crypto.randomUUID() };
}

function customerMessage(error: unknown): string {
  if (!(error instanceof PortalError)) return 'সংযোগ পাওয়া যায়নি। ইন্টারনেট সচল হলে আবার চেষ্টা করুন। এই পাতায় থাকা তথ্য এখনও আছে।';
  if (error.status === 401) return 'সেশনের মেয়াদ শেষ হয়েছে। ব্যক্তিগত অর্ডার দেখতে সক্রিয় নমুনা সেশন প্রয়োজন।';
  if (error.status === 429) return 'অল্প সময়ে কয়েকবার চেষ্টা হয়েছে। একটু পরে আবার চেষ্টা করুন।';
  switch (error.code) {
    case 'price_changed': return 'প্যাকেজের প্রস্তাব বদলেছে। পাতাটি রিফ্রেশ করে নতুন মূল্য দেখে আবার সম্মতি দিন।';
    case 'unavailable': return 'এই সেবা এখন পাওয়া যাচ্ছে না। সেন্টারে সেবা বেছে নিন।';
    case 'retry_conflict': return 'আগের চেষ্টাটি অর্ডার হয়েছে কি না, আগে “আমার অর্ডার দেখুন” থেকে মিলিয়ে নিন।';
    case 'invalid_input': return 'নির্বাচিত নমুনা তথ্য ও সেবার শর্তগুলো আবার দেখুন।';
    case 'not_found': return 'এই সেশনে অর্ডারটি পাওয়া যায়নি। নিজের অর্ডারের তালিকা দেখুন।';
    default: return 'এখন অনুরোধটি শেষ করা যায়নি। কিছুক্ষণ পরে আবার চেষ্টা করুন।';
  }
}

export default function CustomerPortal({ offer, contact, locations }: { offer: Offer; contact: Contact; locations: readonly Location[] }) {
  const [view, setView] = useState<View>('home');
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [retry, setRetry] = useState<{ label: string; act: () => void } | null>(null);
  const [saved, setSaved] = useState('');
  const [draft, setDraft] = useState<CustomerDraft | null>(null);
  const [orders, setOrders] = useState<CustomerOrderView[]>([]);
  const [selected, setSelected] = useState('');
  const [supportOrder, setSupportOrder] = useState('');
  const [category, setCategory] = useState<SupportCategory>('general');
  const [ticket, setTicket] = useState<SupportView | null>(null);
  const pending = useRef(false);
  const draftRef = useRef<CustomerDraft | null>(null);
  const generation = useRef(0);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const attempts = useRef(new Map<string, string>());
  const currentSession = useRef<Session | null>(null);

  const clearPrivate = useCallback(() => {
    generation.current++;
    draftRef.current = null; setDraft(null); setOrders([]); setTicket(null); setSelected(''); setSupportOrder('');
    attempts.current.clear(); setNotice(''); setSaved(''); setRetry(null);
  }, []);

  const receiveSession = useCallback((received: Session) => {
    const value = received.active && (!received.expiresAt || Date.parse(received.expiresAt) <= Date.now()) ?
      { active: false, expiresAt: null } : received;
    if (currentSession.current?.active &&
      (!value.active || currentSession.current.expiresAt !== value.expiresAt)) clearPrivate();
    currentSession.current = value;
    setSession(value);
  }, [clearPrivate]);

  const ownerResponse = useCallback(async <T,>(request: () => Promise<T>) => {
    const epoch = generation.current;
    const expiry = currentSession.current?.expiresAt;
    if (!expiry) throw new PortalError(401, 'session_required');
    const result = await request();
    const identity = await customerRequest('session');
    receiveSession(identity);
    if (generation.current !== epoch || !currentSession.current?.active || currentSession.current.expiresAt !== expiry) {
      throw new PortalError(401, 'session_required');
    }
    return result;
  }, [receiveSession]);

  const failed = useCallback((cause: unknown) => {
    if (cause instanceof PortalError && cause.status === 401) {
      receiveSession({ active: false, expiresAt: null }); setReady(true);
    }
    setError(customerMessage(cause));
  }, [receiveSession]);

  const load = useCallback(async (next: View, start: boolean) => {
    setError(''); setRetry(null); setReady(false); setNotice(''); setTicket(null);
    if (next === 'home') {
      setReady(true);
      return;
    }
    let identity = await customerRequest('session');
    if (!identity.active && start) identity = await customerRequest('session', { action: 'start' });
    receiveSession(identity);
    if (identity.active && next === 'apply' && !draftRef.current) {
      const stored = await ownerResponse(() => customerRequest('draft'));
      let value = stored ?? blankDraft(offer.version);
      if (value.priceVersion !== offer.version) {
        value = { ...value, step: 2, termsAccepted: false, priceVersion: offer.version };
        setNotice('প্যাকেজের মূল্য বদলেছে। নতুন মূল্য দেখে সম্মতি দিন।');
      }
      draftRef.current = value; setDraft(value);
      setSaved(stored ? 'সংরক্ষিত আবেদন ফিরে এসেছে।' : '');
    }
    if (identity.active && (next === 'orders' || next === 'support')) setOrders(await ownerResponse(() => customerRequest('orders')));
    setReady(true);
  }, [offer.version, ownerResponse, receiveSession]);

  const navigate = useCallback((next: View, start: boolean, push: boolean) => {
    if (pending.current) return;
    pending.current = true; setBusy(true); setView(next);
    if (push) {
      const search = next === 'home' ? '' : '?view=' + next;
      if (window.location.search !== search) window.history.pushState(null, '', window.location.pathname + search);
    }
    void load(next, start).catch(failed).finally(() => { pending.current = false; setBusy(false); });
  }, [failed, load]);

  useEffect(() => {
    const sync = () => navigate(readView(), false, false);
    sync(); window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, [navigate]);

  useEffect(() => {
    if (!session?.active || !session.expiresAt) return;
    const expire = () => { receiveSession({ active: false, expiresAt: null }); setError('নমুনা সেশনের মেয়াদ শেষ হয়েছে।'); };
    const timer = window.setTimeout(expire, Math.max(0, Date.parse(session.expiresAt) - Date.now()));
    const recheck = () => {
      if (!document.hidden) void customerRequest('session').then(receiveSession).catch(failed);
    };
    document.addEventListener('visibilitychange', recheck);
    return () => { window.clearTimeout(timer); document.removeEventListener('visibilitychange', recheck); };
  }, [session?.active, session?.expiresAt, failed, receiveSession]);

  useEffect(() => {
    if (view !== 'home' && ready) document.querySelector<HTMLElement>('#customer-content h1')?.focus({ preventScroll: true });
  }, [view, draft?.step, ready]);

  function changeDraft(patch: Partial<CustomerDraft>) {
    if (!draftRef.current || pending.current) return;
    const previous = draftRef.current;
    const next = { ...previous, ...patch };
    const changingStep = next.step !== previous.step;
    draftRef.current = next;
    if (changingStep) {
      // Refresh must restore the same step that the customer sees.
      pending.current = true;
      setBusy(true);
    } else {
      setDraft(next);
    }
    setSaved('নমুনা খসড়া সংরক্ষণ হচ্ছে…'); setError(''); setRetry(null);
    const epoch = generation.current;
    queue.current = queue.current.catch(() => {}).then(async () => {
      try {
        if (epoch !== generation.current || !currentSession.current?.active) return;
        await customerRequest('draft', { action: 'draft', draft: next });
        if (draftRef.current === next) {
          if (changingStep) setDraft(next);
          setSaved('খসড়া সংরক্ষিত। এই সেশনে ফিরে এলে আবার পাবেন।');
        }
      } catch (cause) {
        if (draftRef.current === next) {
          if (changingStep) draftRef.current = previous;
          setSaved('এই পাতায় খসড়া আছে। সংরক্ষণ করতে আবার চেষ্টা করুন।');
          failed(cause);
        }
      } finally {
        if (changingStep) {
          pending.current = false;
          setBusy(false);
        }
      }
    });
  }

  function run(action: () => Promise<void>, label: string) {
    if (pending.current) return;
    const epoch = generation.current;
    pending.current = true; setBusy(true); setError(''); setNotice(''); setRetry(null);
    void action().catch(cause => {
      failed(cause);
      if (generation.current === epoch && currentSession.current?.active) {
        setRetry({ label, act: () => run(action, label) });
      }
    }).finally(() => { pending.current = false; setBusy(false); });
  }

  function keyFor(action: string) {
    let key = attempts.current.get(action);
    if (!key) { key = crypto.randomUUID(); attempts.current.set(action, key); }
    return key;
  }

  function createOrder() {
    const value = draftRef.current;
    if (!value?.service || !value.termsAccepted) return;
    const input: CustomerOrderInput = { name: value.name, mobile: value.mobile, division: value.division, district: value.district,
      locality: value.locality, service: value.service, paymentChoice: value.paymentChoice, priceVersion: value.priceVersion, termsAccepted: true };
    run(async () => {
      await queue.current;
      const order = await ownerResponse(() => customerRequest('order', { action: 'create', input, idempotencyKey: value.idempotencyKey }));
      const owned = await ownerResponse(() => customerRequest('orders'));
      draftRef.current = null; setDraft(null); setSaved('');
      setOrders(owned); setSelected(order.id);
      setView('orders'); window.history.replaceState(null, '', '?view=orders'); setNotice('আপনার নমুনা আবেদন গ্রহণ করা হয়েছে।');
    }, 'একই আবেদন আবার নিশ্চিত করুন');
  }

  function pay(order: CustomerOrderView, choice: PaymentChoice) {
    const action = order.id + '/payment/' + choice;
    run(async () => {
      const changed = await ownerResponse(() => customerRequest('order', { action: 'payment', id: order.id, choice, idempotencyKey: keyFor(action) }));
      attempts.current.delete(action);
      setOrders(prev => prev.map(item => item.id === changed.id ? changed : item)); setNotice('একই অর্ডারে পেমেন্টের পছন্দ সংরক্ষিত হয়েছে।');
    }, 'পেমেন্টের পছন্দ আবার সংরক্ষণ করুন');
  }

  function support() {
    const action = 'support/' + supportOrder + '/' + category;
    run(async () => {
      const result = await ownerResponse(() => customerRequest('support', { action: 'support', id: supportOrder || null, category, idempotencyKey: keyFor(action) }));
      setTicket(result);
    }, 'একই সহায়তার অনুরোধ আবার পাঠান');
  }

  const open = (next: View) => navigate(next, false, true);
  const begin = () => navigate(view === 'home' ? 'apply' : view, true, view === 'home');
  return <div id="customer-content">
    <p className={styles.preview}>স্থানীয় নমুনা সেবা · এখানে বাস্তব বুকিং বা টাকা লেনদেন হয় না।</p>
    {view !== 'home' && <nav className={styles.navigation} aria-label="গ্রাহক মেনু">
      <button onClick={() => open('home')} disabled={busy}>সেবার শুরু</button>
      {view !== 'orders' && <button onClick={() => open('orders')} disabled={busy}>আমার অর্ডার দেখুন</button>}
      {view !== 'support' && <button onClick={() => { setSupportOrder(''); open('support'); }} disabled={busy}>সাহায্য নিন</button>}
    </nav>}
    {error && <div className={styles.error} role="alert"><p>{error}</p>
      {retry ? <button className={styles.textButton} disabled={busy} onClick={retry.act}>{retry.label}</button> :
        view === 'apply' && draft && ready ? <button className={styles.textButton} disabled={busy} onClick={() => changeDraft({})}>খসড়া আবার সংরক্ষণ করুন</button> :
        <button className={styles.textButton} disabled={busy} onClick={() => navigate(view, false, false)}>আবার চেষ্টা করুন</button>}
    </div>}
    {notice && <p className={styles.notice} role="status">{notice}</p>}
    {view === 'home' ? <Landing offer={offer} open={next => next === 'apply' ? begin() : open(next)} busy={busy}/> :
      !ready ? <p className={styles.loading} role="status">{busy ? 'তথ্য আনা হচ্ছে…' : 'সংযোগ ফিরে এলে আবার চেষ্টা করুন।'}</p> :
      !session?.active ? <section className={`${styles.section} ${styles.emptyState}`}><h1 tabIndex={-1}>নমুনা গ্রাহক হিসেবে শুরু করুন</h1>
        <p>নিজের নমুনা আবেদন, অর্ডার বা সাহায্যের অনুরোধ দেখতে এই ব্রাউজারে একটি সেশন প্রয়োজন। সাধারণ ফোন নম্বর বা অর্ডার নম্বর দিয়ে ব্যক্তিগত তথ্য খোলা যাবে না।</p>
        <button className={styles.primary} onClick={begin} disabled={busy}>নতুন নমুনা সেশন শুরু করুন</button></section> :
      view === 'apply' && draft ? <OrderForm {...{ draft, offer, contact, locations, busy, saved }} change={changeDraft} submit={createOrder}/> :
      view === 'orders' ? <Orders orders={orders} chosen={selected} choose={setSelected} pay={pay} apply={() => open('apply')}
        help={id => { setSupportOrder(id); setCategory('general'); open('support'); }} busy={busy}
        readResult={id => ownerResponse(() => customerRequest('result', undefined, {id, sample:'published'}))}/> :
      view === 'support' ? <Support {...{ orders, orderId: supportOrder, category, ticket, setCategory, busy }} setOrder={setSupportOrder} submit={support}/> : null}
  </div>;
}
