'use client';
import {useId, type ReactNode} from 'react';
import {CountryProvider, useCountry} from '@/context/CountryContext';
import {FINANCE_REPORT_STORAGE_KEY, REPORT_COUNTRIES} from '@/lib/finance/country-scope';
import css from './country-scope.module.css';

function ReadyCountry({children}:{children:ReactNode}) {
  const {ready} = useCountry();
  return ready ? children : <p role="status" className={css.notice}>দেশের নির্বাচন যাচাই হচ্ছে…</p>;
}
export function FinanceReportCountryProvider({children}:{children:ReactNode}) {
  return <CountryProvider storageKey={FINANCE_REPORT_STORAGE_KEY} validated><ReadyCountry>{children}</ReadyCountry></CountryProvider>;
}
export function CountryScopeControl({label = 'দেশ নির্বাচন', disabled = false}:{label?:string; disabled?:boolean}) {
  const {selectedCountry,setSelectedCountry,countryNotice} = useCountry();
  const id = useId();
  return <div className={css.control}>
    <label htmlFor={id}>{label}</label>
    <select id={id} value={selectedCountry} disabled={disabled} onChange={event=>setSelectedCountry(event.target.value)}>
      {REPORT_COUNTRIES.map(country=><option key={country} value={country}>{country}</option>)}
    </select>
    <small>AL ISLAH · Finance ও Reports</small>
    {countryNotice&&<p role="status" className={css.notice}>{countryNotice}</p>}
  </div>;
}
export default CountryScopeControl;
