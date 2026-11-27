'use client';

import Link from 'next/link';
import {useRef,useState,type FormEvent} from 'react';
import {REPORT_COUNTRIES,normalizeCountry} from '@/lib/finance/country-scope';
import css from './LeadInbox.module.css';

type Candidate={passportId:string;country:string;linkedAt:string};
const errors:Record<string,string>={
  CANDIDATE_NOT_FOUND:'No matching registered passport was found in that destination.',
  CANDIDATE_ALREADY_LINKED:'This lead already has a different candidate record. Check the link before retrying.',
  LEAD_NOT_CONVERTED:'Refresh the lead and verify its Converted status.',
};

export default function LeadCandidateLink({lead,country}:{lead:number;country:string|null}) {
  const [candidate,setCandidate]=useState<Candidate|null|undefined>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const active=useRef(false);

  async function request(input?:Record<string,unknown>) {
    if(active.current)return;
    active.current=true;
    setBusy(true);setError('');
    try {
      const response=await fetch('/api/lead/candidate?'+new URLSearchParams({lead:String(lead)}),{
        cache:'no-store',signal:AbortSignal.timeout(10000),
        ...(input?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)}:{}),
      });
      const data=await response.json();
      if(!response.ok)throw Error(errors[data.error]??'Candidate link could not be verified. Refresh before retrying.');
      setCandidate(data.candidate);
    }catch(cause){setError(cause instanceof Error?cause.message:'Candidate link unavailable.');}
    finally{active.current=false;setBusy(false);}
  }

  function link(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields=new FormData(event.currentTarget);
    void request({country:fields.get('country'),passportNo:fields.get('passportNo'),confirmed:fields.get('confirmed')==='on'});
  }

  return <details className={css.history} onToggle={event=>{if(event.currentTarget.open){setCandidate(undefined);void request();}}}>
    <summary>Candidate registration link</summary>
    {busy&&<p role="status">Checking candidate record…</p>}
    {error&&<p role="alert">{error}</p>}
    {candidate?<p>Registered passport record #{candidate.passportId} · {candidate.country}</p>:
      candidate===null&&<form className="grid gap-3" onSubmit={link}>
        <Link href="/management/dashboard/passports" prefetch={false}>Open passport registration</Link>
        <label>Candidate passport number<input name="passportNo" className="block w-full rounded border p-2" minLength={5} maxLength={20} autoComplete="off" required/></label>
        <label>Registered destination<select name="country" className="block w-full rounded border p-2" defaultValue={normalizeCountry(country)??''} required>
          <option value="">Select destination</option>{REPORT_COUNTRIES.map(value=><option key={value}>{value}</option>)}
        </select></label>
        <label><input name="confirmed" type="checkbox" required/> I verified that the registered applicant is the person on this lead.</label>
        <button className="min-h-11 justify-self-start rounded border px-3" disabled={busy}>Link registered candidate</button>
      </form>}
    {candidate===undefined&&!busy&&<button type="button" onClick={()=>void request()}>Reload candidate record</button>}
  </details>;
}
