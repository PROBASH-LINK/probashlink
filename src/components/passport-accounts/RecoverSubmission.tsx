'use client';
import {useState} from 'react';
import {accountsError} from './client';
import s from './passport-accounts.module.css';
export default function RecoverSubmission({language,busy,recover}:{language:'bn'|'en';busy:boolean;recover:()=>Promise<void>}){
 const [error,setError]=useState('');const bn=language==='bn';
 return <div className={s.notice} role="status"><p>{bn?'আগের জমার ফল যাচাই বাকি আছে। একই জমাটি পুনরুদ্ধার করুন; নতুন লেনদেন তৈরি হবে না।':'A previous submission needs confirmation. Recover that same submission before starting another transaction.'}</p><button type="button" className={s.button} disabled={busy} onClick={()=>{setError('');void recover().catch(e=>setError(e instanceof Error?e.message:'REQUEST_FAILED'));}}>{busy?(bn?'যাচাই হচ্ছে…':'CHECKING…'):(bn?'আগের জমার ফল যাচাই':'RECOVER SUBMISSION')}</button>{error&&<p role="alert">{accountsError(error,language)}</p>}</div>;
}
