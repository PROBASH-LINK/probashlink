'use client';

import MasterFlightContacts from '@/components/ksa-expenses/MasterFlightContacts';
import MasterFlightNoticeStatus from '@/components/ksa-expenses/MasterFlightNoticeStatus';
import {useCallback, useEffect, useRef, useState} from 'react';
import Link from 'next/link';
import {workflowHref} from '@/lib/master-dashboard/alislah-workflow-navigation';
import MasterRepresentativeForm from '@/components/ksa-expenses/MasterRepresentativeForm';
import {useMasterLanguage} from '@/components/master-dashboard/MasterDashboardPreferences';
import {readKsaWork, useKsaCommand} from '@/lib/alislah-ksa-work/client';
import {FLIGHT_TICKET_LIMIT, validFlightFileName, validAirport, flightTimeInput, flightTimeIso, receiptReminderLocal} from '@/lib/ksa-work/flight-ticket';
import {flightTrackingState} from '@/lib/passports/tracking';
import w from './connected-workflow.module.css';
import modal from '@/components/workflow/workflow-dialog.module.css';

type Snapshot = Awaited<ReturnType<typeof readKsaWork>>;
type Flight = Snapshot['flights'][number];
type FlightFilter = 'all' | 'completed' | 'receiptPending' | 'iqamaPending';
const endpoint = '/api/master/alislah-ksa-work/ticket';
const ticket = (key: string) => endpoint + '?' + new URLSearchParams({key});

async function ticketAction(body: Record<string, unknown>) {
  const response = await fetch(endpoint, {
    method:'POST', credentials:'same-origin', cache:'no-store',
    headers:{'Content-Type':'application/json'}, body:JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw Error(result.error || 'FLIGHT_ASSIGNMENT_UNCONFIRMED');
  return result;
}

async function sha256(file: File) {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

type Attempt = {requestId:string; signature:string; file:File; uploaded:boolean; digest:string};

export default function MasterFlightTickets() {
  const {language} = useMasterLanguage();
  const bn = language === 'bn';
  const t = (en: string, bengali: string) => bn ? bengali : en;
  const [open, setOpen] = useState(false);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<FlightFilter>('all');
  const [selected, setSelected] = useState<Flight | null>(null);
  const [rep, setRep] = useState('');
  const [date, setDate] = useState('');
  const [arrival, setArrival] = useState('');
  const [contactKey,setContactKey]=useState<string|null>(null);
  const [departureAirport, setDepartureAirport] = useState('');
  const [arrivalAirport, setArrivalAirport] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');
  const [notice, setNotice] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const flightSection = useRef<HTMLDetailsElement>(null);
  const attempt = useRef<Attempt | null>(null);
  const sequence = useRef(0);
  const inFlight = useRef(false);
  const command = useKsaCommand();
  const refresh = useCallback(async () => {
    const version = ++sequence.current;
    setLoading(true);
    try {
      const value = await readKsaWork();
      if (version === sequence.current) { setSnapshot(value); setFailed(false); }
      return value;
    } catch (error) {
      if (version === sequence.current) setFailed(true);
      throw error;
    } finally { if (version === sequence.current) setLoading(false); }
  }, []);
  const invalidateReads = useCallback(() => { sequence.current += 1; }, []);
  useEffect(() => {
    function openLinkedSection() {
      if (window.location.hash === '#flight-ticket' && flightSection.current) {
        flightSection.current.open = true;
      }
    }
    openLinkedSection();
    window.addEventListener('hashchange', openLinkedSection);
    return () => window.removeEventListener('hashchange', openLinkedSection);
  }, []);
  useEffect(() => {
    if (!open) return;
    const load = () => { void refresh().catch(() => {}); };
    load();
    window.addEventListener('probashlink:takamol-workflow-updated', load);
    return () => {
      invalidateReads();
      window.removeEventListener('probashlink:takamol-workflow-updated', load);
    };
  }, [open, refresh, invalidateReads]);
  useEffect(() => {
    if (selected && dialog.current && !dialog.current.open) dialog.current.showModal();
    if (!selected && dialog.current?.open) dialog.current.close();
  }, [selected]);

  function edit(row: Flight) {
    setSelected(row);
    setRep(row.representative || '');
    setDate(flightTimeInput(row.flightAt));
    setArrival(flightTimeInput(row.arrivalAt, 'Riyadh'));
    setDepartureAirport(row.departureAirport || '');
    setArrivalAirport(row.arrivalAirport || '');
    setFile(null);
    setCreating(false);
    setProblem('');
    setNotice('');
    attempt.current = null;
  }

  async function assign() {
    if (!selected || !rep || !date || !arrival || (!file && !selected.ticketPath) || inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    setProblem('');
    try {
      const flightAt = flightTimeIso(date);
      const arrivalAt = flightTimeIso(arrival,'Riyadh');
      if (Date.parse(arrivalAt) <= Date.parse(flightAt)) throw Error('ARRIVAL_BEFORE_DEPARTURE');
      if (!validAirport(departureAirport.trim()) || !validAirport(arrivalAirport.trim())) throw Error('INVALID_AIRPORT');
      const base = {key:selected.key, revision:selected.revision, representative:rep, flightAt, arrivalAt,
        departureAirport:departureAirport.trim(), arrivalAirport:arrivalAirport.trim()};
      if (file) {
        if (!validFlightFileName(file.name) || !file.size || file.size > FLIGHT_TICKET_LIMIT) throw Error('INVALID_TICKET_PDF');
        const signature = JSON.stringify(base);
        let pending = attempt.current;
        if (!pending || pending.file !== file || pending.signature !== signature) {
          pending = {requestId:crypto.randomUUID(), signature, file, uploaded:false, digest:await sha256(file)};
          attempt.current = pending;
        }
        const details = {...base, requestId:pending.requestId, name:file.name, size:file.size, sha256:pending.digest};
        if (!pending.uploaded) {
          const prepared = await ticketAction({...details, phase:'prepare'});
          if (prepared.assigned !== true) {
            const upload = new URL(prepared.uploadUrl);
            if (upload.origin !== process.env.NEXT_PUBLIC_SUPABASE_URL || upload.protocol !== 'https:' ||
                !upload.pathname.startsWith('/storage/v1/object/upload/sign/alislah-flight-tickets/incoming/') || upload.username || upload.password) {
              throw Error('TICKET_UPLOAD_INCOMPLETE');
            }
            const put = await fetch(upload, {method:'PUT', body:file, headers:{'Content-Type':'application/pdf', 'x-upsert':'false'},
              credentials:'omit', redirect:'error', signal:AbortSignal.timeout(90000)});
            // A lost response may leave an immutable staged object. Finish checks the bytes against this upload.
            if (!put.ok && ![400,409].includes(put.status)) throw Error('TICKET_UPLOAD_INCOMPLETE');
            pending.uploaded = true;
          }
        }
        await ticketAction({...details, phase:'finish'});
      } else {
        await command('assign', {...base, ticketPath:selected.ticketPath, ticketName:selected.ticketName});
      }
      setSelected(null);
      setNotice(t('Ticket and assignment saved.', 'টিকিট ও দায়িত্ব সংরক্ষিত হয়েছে।'));
      await refresh().catch(() => {});
    } catch (error) {
      const code = error instanceof Error ? error.message : '';
      if (['INVALID_TICKET_PDF','TICKET_UPLOAD_MISMATCH','TICKET_UPLOAD_INCOMPLETE','FLIGHT_CHANGED'].includes(code)) attempt.current = null;
      if (code === 'FLIGHT_CHANGED' || code === 'RECORD_CHANGED') {
        setSelected(null);
        setNotice(t('This passenger changed. Review the updated row before saving.', 'যাত্রীর তথ্য বদলেছে। হালনাগাদ সারিটি দেখে আবার সেভ করুন।'));
        await refresh().catch(() => {});
      } else if (code === 'INVALID_TICKET_PDF') setProblem(t('Choose a valid ticket PDF up to 10 MB.', 'সর্বোচ্চ ১০ এমবির সঠিক টিকিট পিডিএফ দিন।'));
      else if (code === 'INVALID_AIRPORT') setProblem(t('Enter both airport names or codes.', 'দুই বিমানবন্দরের নাম বা কোড দিন।'));
      else if (code === 'ARRIVAL_BEFORE_DEPARTURE') setProblem(t('Arrival must be after departure. Check both local dates and times.', 'সৌদিতে পৌঁছানো অবশ্যই ছাড়ার পরের সময় হবে। দুই জায়গার তারিখ ও সময় মিলিয়ে নিন।'));
      else if (code === 'INVALID_FLIGHT_TIME') setProblem(t('Check both local dates and times.', 'ছাড়া ও পৌঁছানোর স্থানীয় তারিখ এবং সময় মিলিয়ে নিন।'));
      else setProblem(t('Save was not confirmed. Retry with the same ticket and details.', 'সংরক্ষণ নিশ্চিত হয়নি। একই টিকিট ও তথ্য দিয়ে আবার চেষ্টা করুন।'));
    } finally { inFlight.current = false; setSaving(false); }
  }

  const statusByKey = new Map(snapshot?.passengers.map(p => [p.key, p]));
  const receivedAt = new Map<string, string>();
  for (const event of snapshot?.history ?? []) {
    if (event.action !== 'receive' || !Number.isFinite(Date.parse(event.createdAt))) continue;
    const previous = receivedAt.get(event.key);
    if (!previous || Date.parse(previous) < Date.parse(event.createdAt)) receivedAt.set(event.key, event.createdAt);
  }
  const flights = snapshot?.flights ?? [];
  const visible = flights.filter(row => filter === 'all' || flightTrackingState(statusByKey.get(row.key))[filter]);
  return <details id="flight-ticket" ref={flightSection} className={w.section} onToggle={e => setOpen(e.currentTarget.open)}>
    <summary><strong>{t('Flight / Ticket','ফ্লাইট / টিকিট')}<small>AL ISLAH</small></strong><span>{snapshot ? snapshot.flights.length.toLocaleString(bn ? 'bn-BD':'en-GB') : '—'}</span></summary>
    {open && <>
      {failed && <p role="alert" className={w.message}>{t('Flight records could not be loaded.', 'ফ্লাইটের তথ্য পাওয়া যায়নি।')} <button type="button" disabled={loading} onClick={() => {void refresh().catch(() => {});}}>{t('Retry','আবার দেখুন')}</button></p>}
      {loading && !snapshot && <p className={w.message} role="status">{t('Loading…','লোড হচ্ছে…')}</p>}
      {notice && <p role="status" className={w.message}>{notice}</p>}
      {!failed && snapshot && !flights.length && <p className={w.message}>{t('Passengers appear here after Manpower is complete.', 'ম্যানপাওয়ার সম্পন্ন হলে এখানে যাত্রী দেখা যাবে।')}</p>}
      {!failed && flights.length > 0 && <p className={w.message}><label>{t('Flight status','ফ্লাইটের অবস্থা')}{' '}
        <select value={filter} onChange={event => setFilter(event.target.value as FlightFilter)}>
          <option value="all">{t('All records','সব রেকর্ড')}</option>
          <option value="completed">{t('Flight complete · pickup confirmed','ফ্লাইট সম্পন্ন · রিসিভ নিশ্চিত')}</option>
          <option value="receiptPending">{t('Awaiting pickup confirmation','রিসিভ নিশ্চিত করা বাকি')}</option>
          <option value="iqamaPending">{t('Iqama pending after pickup','রিসিভের পর ইকামা বাকি')}</option>
        </select>
      </label></p>}
      {!failed && flights.length > 0 && !visible.length && <p className={w.message} role="status">{t('No flights match this filter.', 'এই ফিল্টারের সঙ্গে মেলা ফ্লাইট নেই।')}</p>}
      {!failed && visible.length > 0 && <div className={w.tableWrap}><table aria-label={t('Flight tickets','ফ্লাইট টিকিট')}><thead className={w.workflowTableHead}><tr>
        {[t('Passenger','যাত্রী'),t('Passport','পাসপোর্ট'),t('Departure · Bangladesh','ছাড়বে · বাংলাদেশ সময়'),t('Arrival · Saudi Arabia','পৌঁছাবে · সৌদি সময়'),t('Saudi representative','সৌদি প্রতিনিধি'),t('Status','অবস্থা'),t('Ticket','টিকিট'),t('Action','করণীয়')].map(title => <th key={title}>{title}</th>)}
      </tr></thead><tbody>{visible.map(row => {
        const passenger = statusByKey.get(row.key);
        const confirmation = passenger?.received ? receivedAt.get(row.key) : undefined;
        return <tr key={row.key}>
          <td data-label={t('Passenger','যাত্রী')}><strong>{row.name}</strong></td><td data-label={t('Passport','পাসপোর্ট')}>{row.passportNo}</td>
          <td data-label={t('Departure · Bangladesh','ছাড়বে · বাংলাদেশ সময়')}>{row.departureAirport && <strong style={{display:'block'}}>{row.departureAirport}</strong>}{row.flightAt ? flightTimeInput(row.flightAt).replace('T',' ') : '—'}</td>
          <td data-label={t('Arrival · Saudi Arabia','পৌঁছাবে · সৌদি সময়')}>{row.arrivalAirport && <strong style={{display:'block'}}>{row.arrivalAirport}</strong>}{row.arrivalAt ? <>{flightTimeInput(row.arrivalAt,'Riyadh').replace('T',' ')}{!passenger?.received && <small style={{display:'block'}}>{t('Receipt check','রিসিভ যাচাই')}: {receiptReminderLocal(row.arrivalAt)}</small>}</> : '—'}</td>
          <td data-label={t('Representative','প্রতিনিধি')}>{row.representative ? <Link href={workflowHref('work', row.representative)} prefetch={false}>{row.representative}</Link> : '—'}{row.staff && <small className="block">{t('Assigned staff','দায়িত্বপ্রাপ্ত স্টাফ')} · {row.staff}</small>}</td>
          <td data-label={t('Status','অবস্থা')}>{passenger ? [
            passenger.left ? t('Left independently','নিজ দায়িত্বে চলে গেছেন') : passenger.working ? t('Work started','কাজ দেওয়া হয়েছে') : passenger.received ? t('Received','রিসিভ হয়েছে') : t('Awaiting receipt','রিসিভ বাকি'),
            passenger.iqamaIssued ? t('Iqama issued','ইকামা হয়েছে') : t('Iqama pending','ইকামা বাকি'),
            passenger.completed ? t('Kafala complete','কাফালা সম্পন্ন') : t('Kafala incomplete','কাফালা অসম্পূর্ণ')
          ].join(' · ') : row.representative ? '—' : t('Unassigned','দায়িত্ব দেওয়া হয়নি')}{confirmation && <small className="block">{t('Pickup confirmed · Saudi time','রিসিভ নিশ্চিত · সৌদি সময়')}{' '}<time dateTime={confirmation}>{flightTimeInput(confirmation, 'Riyadh').replace('T', ' ')}</time></small>}<details><summary>{t('WhatsApp status','WhatsApp অবস্থা')}</summary><MasterFlightNoticeStatus notices={row.notifications??[]} t={t}/></details></td>
          <td data-label={t('Ticket','টিকিট')}>{row.ticketPath ? <a href={ticket(row.key)} target="_blank" rel="noopener noreferrer">{t('Open PDF','পিডিএফ খুলুন')}</a> : '—'}</td>
          <td data-label={t('Action','করণীয়')}><div className={w.rowActions}><button type="button" disabled={failed} onClick={()=>setContactKey(row.key)}>{t('WhatsApp permission','WhatsApp অনুমতি')}</button>{!row.locked && <button type="button" disabled={failed} onClick={() => edit(row)}>{row.representative ? t('Edit ticket','টিকিট সম্পাদনা') : t('Ticket & assign','টিকিট ও দায়িত্ব')}</button>}
          {row.representative && <Link href={workflowHref('work', row.representative)} prefetch={false}>{t('Work Expense','কাজের হিসাব')}</Link>}</div></td>
        </tr>;
      })}</tbody></table></div>}
    </>}
    {snapshot&&contactKey&&snapshot.flights.find(row=>row.key===contactKey)&&<MasterFlightContacts
      key={contactKey}
      flight={snapshot.flights.find(row=>row.key===contactKey)!}
      onClose={()=>setContactKey(null)}
      onChange={()=>{void refresh().catch(()=>{});}}
    />}
    <dialog ref={dialog} className={modal.dialog} aria-label={t('Ticket and assignment','টিকিট ও দায়িত্ব')} onCancel={e => {e.preventDefault(); if (!inFlight.current) setSelected(null);}}>
      {selected && <><header className={modal.header}><h2>{t('Flight / Ticket','ফ্লাইট / টিকিট')}</h2><button className={modal.close} type="button" disabled={saving} aria-label={t('Close','বন্ধ করুন')} onClick={() => setSelected(null)}>×</button></header>
      <div className={modal.body}><div className={modal.identity}><strong>{selected.name}</strong><p>{selected.passportNo}</p></div>
        <label>{t('Departure airport','যাত্রার বিমানবন্দর')}<input maxLength={120} value={departureAirport} disabled={saving || creating} onChange={e => setDepartureAirport(e.target.value)}/></label>
        <label>{t('Departure date & time · Bangladesh','ছাড়ার তারিখ ও সময় · বাংলাদেশ')}<input type="datetime-local" value={date} disabled={saving || creating} onChange={e => setDate(e.target.value)}/></label>
        <label>{t('Arrival airport','সৌদির বিমানবন্দর')}<input maxLength={120} value={arrivalAirport} disabled={saving || creating} onChange={e => setArrivalAirport(e.target.value)}/></label>
        <label>{t('Arrival date & time · Saudi Arabia','পৌঁছানোর তারিখ ও সময় · সৌদি আরব')}<input type="datetime-local" value={arrival} disabled={saving || creating} onChange={e => setArrival(e.target.value)}/></label>
        {arrival && Number.isFinite(Date.parse(arrival+':00+03:00')) && <small>{t('Receipt check · Saudi time','রিসিভ যাচাই · সৌদি সময়')}: {receiptReminderLocal(arrival+':00+03:00')}</small>}
        <label>{t('Ticket PDF · max 10 MB','টিকিট পিডিএফ · সর্বোচ্চ ১০ এমবি')}<input type="file" accept="application/pdf,.pdf" disabled={saving || creating} onChange={e => {setFile(e.target.files?.[0] ?? null); setProblem('');}}/></label>
        {selected.ticketPath && <a href={ticket(selected.key)} target="_blank" rel="noopener noreferrer">{t('Current ticket','বর্তমান টিকিট')}</a>}
        <label>{t('Saudi representative','সৌদি প্রতিনিধি')}<select value={rep} disabled={saving || creating} onChange={e => setRep(e.target.value)}><option value="">{t('Select representative','প্রতিনিধি বাছাই করুন')}</option>{snapshot?.representatives.map(person => <option key={person.name} value={person.name}>{person.name}</option>)}</select></label>
        {rep && !snapshot?.representatives.some(person => person.name === rep && person.whatsapp && person.whatsappConsent) && <small role="status">{t('No confirmed WhatsApp contact for this representative.', 'এই প্রতিনিধির সম্মতিসহ WhatsApp নম্বর নেই।')}</small>}
        {!creating && <button type="button" disabled={saving} onClick={() => setCreating(true)}>{t('+ New representative','+ নতুন প্রতিনিধি')}</button>}
        {creating && <MasterRepresentativeForm onCancel={() => setCreating(false)} onSave={async input => {
          await command('rep_add', input);
          const value = await refresh();
          const found = value.representatives.find(person => person.name.toLowerCase() === input.name.trim().toLowerCase());
          if (!found) throw Error('REPRESENTATIVE_NOT_FOUND');
          setRep(found.name); setCreating(false);
        }}/>}
        {problem && <p role="alert" className={modal.error}>{problem}</p>}
      </div><footer className={modal.footer}><button type="button" disabled={saving} onClick={() => setSelected(null)}>{t('Cancel','বাতিল')}</button>
        <button type="button" disabled={saving || creating || !rep || !date || !arrival || !validAirport(departureAirport.trim()) || !validAirport(arrivalAirport.trim()) || (!file && !selected.ticketPath)} onClick={() => void assign()}>{saving ? t('Saving…','সেভ হচ্ছে…') : t('Save & assign','সংরক্ষণ ও দায়িত্ব দিন')}</button></footer></>}
    </dialog>
  </details>;
}
