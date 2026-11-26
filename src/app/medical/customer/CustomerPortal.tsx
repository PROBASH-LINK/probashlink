'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { CustomerDraft, CustomerOrderInput, CustomerOrderView, PaymentChoice, SupportCategory } from '@/lib/medical/customer-order';
import Landing from './Landing';
import OrderForm from './OrderForm';
import { Orders, Support } from './OrderActivity';
import { customerRequest, PortalError, readView, type Contact, type Location, type Offer, type Session, type SupportView, type View } from './portal-api';
import { useMedicalPreferences } from '@/components/medical-ui/MedicalPreferences';
import type { MedicalText } from '@/lib/medical/ui-preferences';
import styles from './customer.module.css';

function blankDraft(version: string): CustomerDraft {
  return { step: 1, name: '', mobile: '', division: '', district: '', locality: '', service: null, tier: 'normal', paymentChoice: 'pay_later',
    termsAccepted: false, priceVersion: version, idempotencyKey: crypto.randomUUID() };
}

function customerMessage(error: unknown, t: MedicalText): string {
  if (!(error instanceof PortalError)) return t('Could not connect. Try again when the internet is working. The information on this page is still here.', 'সংযোগ পাওয়া যায়নি। ইন্টারনেট সচল হলে আবার চেষ্টা করুন। এই পাতায় থাকা তথ্য এখনও আছে।');
  if (error.status === 401) return t('Your session has expired. An active sample session is needed to view private orders.', 'সেশনের মেয়াদ শেষ হয়েছে। ব্যক্তিগত অর্ডার দেখতে সক্রিয় নমুনা সেশন প্রয়োজন।');
  if (error.status === 429) return t('You have tried several times in a short while. Please try again in a little while.', 'অল্প সময়ে কয়েকবার চেষ্টা হয়েছে। একটু পরে আবার চেষ্টা করুন।');
  switch (error.code) {
    case 'price_changed': return t('The package offer has changed. Refresh the page, review the new price and agree again.', 'প্যাকেজের প্রস্তাব বদলেছে। পাতাটি রিফ্রেশ করে নতুন মূল্য দেখে আবার সম্মতি দিন।');
    case 'unavailable': return t('This service is not available right now. Choose service at the center.', 'এই সেবা এখন পাওয়া যাচ্ছে না। সেন্টারে সেবা বেছে নিন।');
    case 'retry_conflict': return t('Check first under “View my orders” whether your earlier attempt created an order.', 'আগের চেষ্টাটি অর্ডার হয়েছে কি না, আগে “আমার অর্ডার দেখুন” থেকে মিলিয়ে নিন।');
    case 'invalid_input': return t('Please review the selected sample details and the service terms again.', 'নির্বাচিত নমুনা তথ্য ও সেবার শর্তগুলো আবার দেখুন।');
    case 'not_found': return t('The order was not found in this session. See the list of your own orders.', 'এই সেশনে অর্ডারটি পাওয়া যায়নি। নিজের অর্ডারের তালিকা দেখুন।');
    default: return t('The request could not be completed right now. Please try again in a little while.', 'এখন অনুরোধটি শেষ করা যায়নি। কিছুক্ষণ পরে আবার চেষ্টা করুন।');
  }
}

export default function CustomerPortal({ offer, contact, locations }: { offer: Offer; contact: Contact; locations: readonly Location[] }) {
  const { t } = useMedicalPreferences();
  // Callbacks read the latest translator through a ref so a language switch re-renders text without reloading data.
  const latestText = useRef(t);
  useEffect(() => { latestText.current = t; }, [t]);
  const say = useCallback<MedicalText>((en, bn) => latestText.current(en, bn), []);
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
    setError(customerMessage(cause, say));
  }, [receiveSession, say]);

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
      if (value.priceVersion !== offer.version || !value.tier) {
        value = { ...value, step: 2, termsAccepted: false, priceVersion: offer.version, tier: value.tier ?? 'normal' };
        setNotice(say('The package price has changed. Review the new price and agree.', 'প্যাকেজের মূল্য বদলেছে। নতুন মূল্য দেখে সম্মতি দিন।'));
      }
      draftRef.current = value; setDraft(value);
      setSaved(stored ? say('Your saved application has been restored.', 'সংরক্ষিত আবেদন ফিরে এসেছে।') : '');
    }
    if (identity.active && (next === 'orders' || next === 'support')) setOrders(await ownerResponse(() => customerRequest('orders')));
    setReady(true);
  }, [offer.version, ownerResponse, receiveSession, say]);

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
    const expire = () => { receiveSession({ active: false, expiresAt: null }); setError(say('The sample session has expired.', 'নমুনা সেশনের মেয়াদ শেষ হয়েছে।')); };
    const timer = window.setTimeout(expire, Math.max(0, Date.parse(session.expiresAt) - Date.now()));
    const recheck = () => {
      if (!document.hidden) void customerRequest('session').then(receiveSession).catch(failed);
    };
    document.addEventListener('visibilitychange', recheck);
    return () => { window.clearTimeout(timer); document.removeEventListener('visibilitychange', recheck); };
  }, [session?.active, session?.expiresAt, failed, receiveSession, say]);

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
    setSaved(say('Saving sample draft…', 'নমুনা খসড়া সংরক্ষণ হচ্ছে…')); setError(''); setRetry(null);
    const epoch = generation.current;
    queue.current = queue.current.catch(() => {}).then(async () => {
      try {
        if (epoch !== generation.current || !currentSession.current?.active) return;
        await customerRequest('draft', { action: 'draft', draft: next });
        if (draftRef.current === next) {
          if (changingStep) setDraft(next);
          setSaved(say('Draft saved. You will find it again when you return in this session.', 'খসড়া সংরক্ষিত। এই সেশনে ফিরে এলে আবার পাবেন।'));
        }
      } catch (cause) {
        if (draftRef.current === next) {
          if (changingStep) draftRef.current = previous;
          setSaved(say('The draft is on this page. Try again to save it.', 'এই পাতায় খসড়া আছে। সংরক্ষণ করতে আবার চেষ্টা করুন।'));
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
      locality: value.locality, service: value.service, tier: value.tier, paymentChoice: value.paymentChoice, priceVersion: value.priceVersion, termsAccepted: true };
    run(async () => {
      await queue.current;
      const order = await ownerResponse(() => customerRequest('order', { action: 'create', input, idempotencyKey: value.idempotencyKey }));
      const owned = await ownerResponse(() => customerRequest('orders'));
      draftRef.current = null; setDraft(null); setSaved('');
      setOrders(owned); setSelected(order.id);
      setView('orders'); window.history.replaceState(null, '', '?view=orders'); setNotice(say('Your sample application has been accepted.', 'আপনার নমুনা আবেদন গ্রহণ করা হয়েছে।'));
    }, say('Confirm the same application again', 'একই আবেদন আবার নিশ্চিত করুন'));
  }

  function pay(order: CustomerOrderView, choice: PaymentChoice) {
    const action = order.id + '/payment/' + choice;
    run(async () => {
      const changed = await ownerResponse(() => customerRequest('order', { action: 'payment', id: order.id, choice, idempotencyKey: keyFor(action) }));
      attempts.current.delete(action);
      setOrders(prev => prev.map(item => item.id === changed.id ? changed : item)); setNotice(say('Your payment choice has been saved on the same order.', 'একই অর্ডারে পেমেন্টের পছন্দ সংরক্ষিত হয়েছে।'));
    }, say('Save the payment choice again', 'পেমেন্টের পছন্দ আবার সংরক্ষণ করুন'));
  }

  function support() {
    const action = 'support/' + supportOrder + '/' + category;
    run(async () => {
      const result = await ownerResponse(() => customerRequest('support', { action: 'support', id: supportOrder || null, category, idempotencyKey: keyFor(action) }));
      setTicket(result);
    }, say('Send the same help request again', 'একই সহায়তার অনুরোধ আবার পাঠান'));
  }

  const open = (next: View) => navigate(next, false, true);
  const begin = () => navigate(view === 'home' ? 'apply' : view, true, view === 'home');
  return <div id="customer-content">
    <p className={styles.preview}>{t('Local sample service · no real booking or money transaction happens here.', 'স্থানীয় নমুনা সেবা · এখানে বাস্তব বুকিং বা টাকা লেনদেন হয় না।')}</p>
    {view !== 'home' && <nav className={styles.navigation} aria-label={t('Customer menu', 'গ্রাহক মেনু')}>
      <button onClick={() => open('home')} disabled={busy}>{t('Service start', 'সেবার শুরু')}</button>
      {view !== 'orders' && <button onClick={() => open('orders')} disabled={busy}>{t('View my orders', 'আমার অর্ডার দেখুন')}</button>}
      {view !== 'support' && <button onClick={() => { setSupportOrder(''); open('support'); }} disabled={busy}>{t('Get help', 'সাহায্য নিন')}</button>}
    </nav>}
    {error && <div className={styles.error} role="alert"><p>{error}</p>
      {retry ? <button className={styles.textButton} disabled={busy} onClick={retry.act}>{retry.label}</button> :
        view === 'apply' && draft && ready ? <button className={styles.textButton} disabled={busy} onClick={() => changeDraft({})}>{t('Save the draft again', 'খসড়া আবার সংরক্ষণ করুন')}</button> :
        <button className={styles.textButton} disabled={busy} onClick={() => navigate(view, false, false)}>{t('Try again', 'আবার চেষ্টা করুন')}</button>}
    </div>}
    {notice && <p className={styles.notice} role="status">{notice}</p>}
    {view === 'home' ? <Landing offer={offer} open={next => next === 'apply' ? begin() : open(next)} busy={busy}/> :
      !ready ? <p className={styles.loading} role="status">{busy ? t('Loading information…', 'তথ্য আনা হচ্ছে…') : t('Try again when the connection is back.', 'সংযোগ ফিরে এলে আবার চেষ্টা করুন।')}</p> :
      !session?.active ? <section className={`${styles.section} ${styles.emptyState}`}><h1 tabIndex={-1}>{t('Start as a sample customer', 'নমুনা গ্রাহক হিসেবে শুরু করুন')}</h1>
        <p>{t('You need a session in this browser to see your own sample applications, orders or help requests. Private information cannot be opened with just a phone number or order number.', 'নিজের নমুনা আবেদন, অর্ডার বা সাহায্যের অনুরোধ দেখতে এই ব্রাউজারে একটি সেশন প্রয়োজন। সাধারণ ফোন নম্বর বা অর্ডার নম্বর দিয়ে ব্যক্তিগত তথ্য খোলা যাবে না।')}</p>
        <button className={styles.primary} onClick={begin} disabled={busy}>{t('Start a new sample session', 'নতুন নমুনা সেশন শুরু করুন')}</button></section> :
      view === 'apply' && draft ? <OrderForm {...{ draft, offer, contact, locations, busy, saved }} change={changeDraft} submit={createOrder}/> :
      view === 'orders' ? <Orders orders={orders} chosen={selected} choose={setSelected} pay={pay} apply={() => open('apply')}
        help={id => { setSupportOrder(id); setCategory('general'); open('support'); }} busy={busy}
        readResult={id => ownerResponse(() => customerRequest('result', undefined, {id, sample:'published'}))}/> :
      view === 'support' ? <Support {...{ orders, orderId: supportOrder, category, ticket, setCategory, busy }} setOrder={setSupportOrder} submit={support}/> : null}
  </div>;
}
