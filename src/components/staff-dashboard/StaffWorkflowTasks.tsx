'use client';

import Link from 'next/link';
import {useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import type {ManagementProfile} from '@/components/command-center/ManagementNavigation';
import type {CompanyId} from '@/lib/companies/catalog';
import {ReadFailure,readJsonWithRetry} from '@/lib/dashboard/read-json';
import {assignedTrackingIdentities,readAssignedTracking} from '@/lib/passports/assigned-tracking';
import {supabase} from '@/lib/supabase';
import {dhakaTaskDay,priorityLabels,taskLabels,workflowTasks,type TaskLanguage} from '@/lib/staff-work/tasks';
import {workflowNotificationDraft} from '@/lib/staff-work/notification-draft';
import {parseStaffWorkflowPage,staffWorkflowPageSize} from '@/lib/staff-work/workflow-source';
import {staffHref} from './navigation';
import styles from './staff.module.css';

const states = ['open','pending','in-progress','overdue','completed'] as const;

export default function StaffWorkflowTasks({company,profile,identity,language}: {
  company:CompanyId;profile:ManagementProfile;identity:string;language:TaskLanguage;
}) {
  const [open,setOpen] = useState(false);
  const [page,setPage] = useState(0);
  const [localPage,setLocalPage] = useState(0);
  const [filter,setFilter] = useState<typeof states[number]>('open');
  const [draftId,setDraftId] = useState('');
  const staff = assignedTrackingIdentities(profile);
  const allowed = profile.role === 'Staff' && staff.length > 0;
  const t = (bn:string,en:string) => language==='bn'?bn:en;
  const query = useQuery({
    queryKey:['staff-workflow-tasks',identity,company,page],enabled:open&&allowed,retry:false,
    queryFn:async ({signal})=>{
      if(company==='alislah') return {rows:await readAssignedTracking(supabase,staff,signal),total:0};
      const search=new URLSearchParams({view:'workflow',page:String(page),filter:'ALL_PASSPORT'});
      const data=await readJsonWithRetry(`/api/companies/${company}/read-model?${search}`,signal);
      return parseStaffWorkflowPage(data,company,page,staff);
    },
  });
  if(!allowed)return null;
  const today=query.dataUpdatedAt?dhakaTaskDay(new Date(query.dataUpdatedAt)):'';
  const rows=query.data&&!query.isError?workflowTasks(company,query.data.rows,today):[];
  const visible=rows.filter(task=>filter==='open'?task.state!=='completed':task.state===filter)
    .sort((a,b)=>Number(b.state==='overdue')-Number(a.state==='overdue'));
  const alIslah=company==='alislah';
  const limit=12;
  const pages=Math.max(1,Math.ceil(alIslah?visible.length/limit:(query.data?.total??0)/staffWorkflowPageSize));
  const position=alIslah?Math.min(localPage,pages-1):page;
  const displayed=alIslah?visible.slice(position*limit,(position+1)*limit):visible;
  const move=(next:number)=>{setDraftId('');if(alIslah)setLocalPage(next);else setPage(next);};
  const workflow=staffHref(company,'workflow');
  const error=query.error instanceof ReadFailure&&[401,403].includes(query.error.status)
    ?t('ওয়ার্কফ্লো দেখার অনুমতি যাচাই হয়নি।','Access to workflow tasks could not be verified.')
    :t('ওয়ার্কফ্লোর তথ্য পাওয়া যায়নি।','Workflow task data is unavailable.');

  return <details className={`${styles.panel} my-4 p-4`} onToggle={event=>setOpen(event.currentTarget.open)}>
    <summary className="cursor-pointer text-base font-semibold">{t('আমার ওয়ার্কফ্লো কাজ','My workflow tasks')}</summary>
    {open&&<>
      <div className="my-3 flex flex-wrap items-center gap-3 text-sm">
        <label className="flex items-center gap-2">{t('অবস্থা','Status')}
          <select className="rounded border border-line-gray-300 bg-surface-white p-2" value={filter} onChange={event=>{
            setFilter(event.target.value as typeof filter);setLocalPage(0);setDraftId('');
          }}>
            {states.map(value=><option key={value} value={value}>{value==='open'?t('বাকি কাজ','Open work'):taskLabels[value][language]}</option>)}
          </select>
        </label>
        {workflow&&<Link href={workflow} prefetch={false} className="underline">{t('মূল ওয়ার্কফ্লো খুলুন','Open workflow records')}</Link>}
      </div>
      {query.isPending?<p role="status">{t('কাজ লোড হচ্ছে…','Loading workflow tasks…')}</p>
        :query.isError?<p role="alert">{error}{' '}<button type="button" className="underline" onClick={()=>void query.refetch()}>{t('আবার চেষ্টা করুন','Try again')}</button></p>
        :<>
          <p className="mb-2 text-sm" role="status">{alIslah?t('নিজের সৌদি আরবের রেকর্ড','Assigned Saudi Arabia records'):t('এই ওয়ার্কফ্লো পৃষ্ঠার রেকর্ড','Current workflow page')}{' · '}{visible.length}</p>
          {displayed.length===0?<p className="py-3">{t('এই ভিউয়ে মেলা কাজ নেই।','No matching tasks in this view.')}</p>
            :<ul className="divide-y divide-line-gray-200">
              {displayed.map(task=>{
                const draft=workflowNotificationDraft(company,task,language);
                return <li key={task.id} className="py-3 text-sm">
                  <p className="font-semibold">{task.reference} · {task.title[language]}</p>
                  <p>{task.owner} · {taskLabels[task.state][language]} · {priorityLabels[task.priority][language]}</p>
                  {task.plannedFlightDay&&<p>{t('নির্ধারিত ফ্লাইট','Scheduled flight')}{' '}<time dateTime={task.plannedFlightDay}>{task.plannedFlightDay}</time></p>}
                  {task.milestoneAt&&<p>{t('নথিভুক্ত ধাপের তারিখ','Recorded stage date')}{' '}<time dateTime={task.milestoneAt}>{task.milestoneAt.slice(0,10)}</time></p>}
                  {draft&&<button type="button" className="mt-1 underline" aria-expanded={draftId===task.id}
                    onClick={()=>setDraftId(draftId===task.id?'':task.id)}>{task.state==='overdue'?t('এস্কেলেশন খসড়া','Escalation draft'):t('রিমাইন্ডার খসড়া','Reminder draft')}</button>}
                  {draft&&draftId===task.id&&<label key={draft.key} className="mt-2 block">
                    {draft.audience==='management'?t('ম্যানেজমেন্ট পর্যালোচনার খসড়া','Management review draft'):t('দায়িত্বপ্রাপ্ত স্টাফের জন্য খসড়া','Assigned staff draft')}
                    <textarea readOnly rows={3} value={draft.body} className="mt-1 block w-full rounded border border-line-gray-300 bg-surface-white p-2"/>
                  </label>}
                </li>;
              })}
            </ul>}
          {(pages>1||position>0)&&<div className="mt-3 flex items-center gap-3 text-sm">
            <button type="button" disabled={position===0} onClick={()=>move(position-1)}>{t('আগের পৃষ্ঠা','Previous')}</button>
            <span>{position+1} / {pages}</span>
            <button type="button" disabled={position+1>=pages} onClick={()=>move(position+1)}>{t('পরের পৃষ্ঠা','Next')}</button>
          </div>}
        </>}
    </>}
  </details>;
}
