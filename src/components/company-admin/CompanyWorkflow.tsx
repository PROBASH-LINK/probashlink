'use client';
import {ArrowUpRight,ChevronLeft,ChevronRight,FileCheck2,RefreshCw,Search} from 'lucide-react';
import {Toaster} from '@/components/theme/ThemedToaster';
import WorkflowModal from '@/app/management/dashboard/passports/workflow/WorkflowModal';
import type {useWorkflowPageLogic} from '@/app/management/dashboard/passports/workflow/useWorkflowPageLogic';
import {workflowSource, type WorkflowPassport} from '@/app/management/dashboard/passports/workflow/workflow-types';
import PassportTrackingPanel from '@/components/passports/PassportTrackingPanel';
import type {OperationsAdapter} from '@/lib/companies/srp-operations';
import {useCompanyAdminLanguage} from './CompanyAdminPreferences';
import s from './company-workflow.module.css';
export const companyWorkflowStages=[
 {key:'takamol_ticket_status',label:'Takamol Request',options:['LOAD-UNLOAD WORKER','WAREHOUSE WORKER','TRANSPORT CAR WORKER','PACKAGING WORKER']},
 {key:'tasheer_status',label:'Mofa and Finger Request',options:['MISSED','DONE']},
 {key:'bmet_training_status',label:'Manpower Request',options:['DONE']},
];
type Props={model:ReturnType<typeof useWorkflowPageLogic>;readOnly?:boolean;error?:string;onRetry?:()=>void;workspace?:OperationsAdapter;policeStatus?:(item:WorkflowPassport)=>React.ReactNode};
export function workflowStatus(value:unknown){if(typeof value!=='string'||!value.trim())return {text:'Pending',tone:'pending'};const status=value.split('|')[0].trim();return {text:status,tone:/^(DONE|COMPLETE|COMPLETED|PASSED|FIT)$/i.test(status)?'complete':/^(FAILED|MISSED|UNFIT)$/i.test(status)?'failed':/^(SCHEDULED|IN-PROGRESS|PROCESSING)$/i.test(status)?'progress':'pending'};}
export default function CompanyWorkflow({model,readOnly=false,error,onRetry,workspace,policeStatus}:Props){
 const {language}=useCompanyAdminLanguage(),t=(bn:string,en:string)=>language==='bn'?bn:en;
 const {states:a,setters:b,handlers:h}=model;const pages=Math.max(1,Math.ceil(a.totalCount/21));
 const stages=[...companyWorkflowStages,...(policeStatus?[{key:'police_status',label:t('পুলিশ ক্লিয়ারেন্স','Police clearance'),options:['YES','NO']}]:[])];
 const date=(value:unknown)=>{if(typeof value!=='string'||!value||!Number.isFinite(Date.parse(value)))return '—';return new Date(value).toLocaleDateString(language==='bn'?'bn-BD':'en-GB',{day:'2-digit',month:'short',year:'numeric',timeZone:'Asia/Dhaka'});};
 function request(item:WorkflowPassport,stage:typeof companyWorkflowStages[number]){if(stage.key==='police_status'&&policeStatus)return <label><small>{stage.label}</small>{policeStatus(item)}</label>;const value=workflowStatus(item[stage.key]);return <button className={s.request} data-tone={value.tone} disabled={readOnly||!a.canEdit} aria-label={`${stage.label} · ${item.name??item.id}`} aria-haspopup="dialog" onClick={()=>b.setModalConfig({isOpen:true,passport:item,editingField:stage.key,currentStatus:typeof item[stage.key]==='string'?item[stage.key] as string:''})}><span><small>{stage.label}</small><strong>{value.text}</strong></span><ArrowUpRight size={16}/></button>;}
 return <section className={s.page} aria-label={t('ওয়ার্কফ্লো','Workflow')}><Toaster position="top-center"/>
 <div hidden={Boolean(error) || a.loading}>
   <PassportTrackingPanel rows={a.displayPassports.map(row => row[workflowSource])}
     country={a.selectedCountry} language={language} currentPage/>
 </div>
 <div className={s.toolbar}><label className={s.search}><Search size={17}/><input aria-label={t('নাম বা পাসপোর্ট খুঁজুন','Search name or passport')} value={a.searchTerm} placeholder={t('নাম বা পাসপোর্ট খুঁজুন…','Search name or passport…')} onChange={e=>{b.setSearchTerm(e.target.value);b.setPage(0);}}/></label><span className={s.scope}>{a.selectedCountry}</span><button className={s.refresh} onClick={onRetry??h.fetchWorkflows} disabled={a.loading}><RefreshCw size={16}/>{t('রিফ্রেশ','Refresh')}</button></div>
 {error?<div role="alert" className={s.empty}><p>{error}</p><button onClick={onRetry??h.fetchWorkflows}>{t('আবার চেষ্টা করুন','Try again')}</button></div>:a.loading?<p role="status" className={s.empty}>{t('ওয়ার্কফ্লো লোড হচ্ছে…','Loading workflow…')}</p>:!a.displayPassports.length?<div className={s.empty}><FileCheck2 size={28}/><p>{t('এই ফিল্টারে কোনো পাসপোর্ট পাওয়া যায়নি।','No passports found for this filter.')}</p></div>:<>
 <div className={s.tableWrap}><table><thead><tr>{['ID & Category','Date & Staff','Name & Passport',...stages.map(stage=>stage.label)].map(title=><th key={title} scope="col">{title}</th>)}</tr></thead><tbody>{a.displayPassports.map((item)=><tr key={String(item.id)}><td><strong className={s.id}>#{String(item.id)}</strong><small>{String(item.category||'—')}</small></td><td><strong>{date(item.date)}</strong><small>{String(item.staff||'—')}</small></td><td><strong className={s.name}>{String(item.name||'—')}</strong><small className={s.passport}>{String(item.passport_no||'—')}</small></td>{stages.map(stage=><td key={stage.key}>{request(item,stage)}</td>)}</tr>)}</tbody></table></div>
 <div className={s.cards}>{a.displayPassports.map((item)=><article key={String(item.id)}><div className={s.cardMeta}><div><strong className={s.id}>#{String(item.id)}</strong><small>{String(item.category||'—')}</small></div><div><strong>{date(item.date)}</strong><small>{String(item.staff||'—')}</small></div></div><h2>{String(item.name||'—')}</h2><p className={s.passport}>{String(item.passport_no||'—')}</p><div className={s.cardRequests}>{stages.map(stage=><div key={stage.key}>{request(item,stage)}</div>)}</div></article>)}</div>
 </>}
 {!error&&!a.loading&&<footer className={s.pagination}><span>{t('মোট','Total')} {a.totalCount.toLocaleString(language==='bn'?'bn-BD':'en-GB')} · {t('পৃষ্ঠা','Page')} {a.page+1} / {pages}</span><div><button aria-label="Previous workflow page" disabled={a.page===0} onClick={()=>b.setPage(a.page-1)}><ChevronLeft size={17}/>{t('আগের','Previous')}</button><button aria-label="Next workflow page" disabled={a.page+1>=pages} onClick={()=>b.setPage(a.page+1)}>{t('পরের','Next')}<ChevronRight size={17}/></button></div></footer>}
 {!readOnly&&a.canEdit&&a.modalConfig.isOpen&&<WorkflowModal mofaRequest={a.modalConfig.editingField==='tasheer_status'} workspace={workspace} isOpen={a.modalConfig.isOpen} onClose={()=>b.setModalConfig({...a.modalConfig,isOpen:false})} onSuccess={h.handleUpdateOptimistic} passport={a.modalConfig.passport} editingField={a.modalConfig.editingField} currentStatus={a.modalConfig.currentStatus} selectedCountry={a.selectedCountry} workflowColumns={companyWorkflowStages}/>}
 </section>;
}
