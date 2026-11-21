'use client';

import {Fragment,useEffect,useState} from 'react';
import {ArrowUpRight,Check,Eye,KeyRound,Minus,ShieldCheck,UserCog,Users} from 'lucide-react';
import type {CompanyId} from '@/lib/companies/catalog';
import type {CompanyScope,Language} from '@/lib/master-dashboard/control-center';
import {employeeRoles,employeeRoleDescription,employeeRoleLabel,isEmployeeRole,type EmployeeRole,type EmployeeRow} from '@/lib/master-staff/model';
import {PremiumDonut,PremiumKpis,PremiumPanel,PremiumTabs,type AccessTab} from './AgencyPremiumPanels';
import shared from './agency-dashboard.module.css';
import s from './agency-record-widgets.module.css';

type Entry=Pick<EmployeeRow,'id'|'name'|'username'|'email'|'role'|'active'|'status'|'protected'|'department'>;
type StaffPage={rows:Entry[];total:number;size:number;readOnly:boolean|null};
type StaffRead={key:string;data:StaffPage|null;error?:'session'|'denied'|'unavailable'};
type Props={scope:CompanyScope;names:Record<CompanyId,string>;language:Language;enabled:boolean;action:AccessTab;onAction:(tab:AccessTab)=>void};

function readPage(body:Record<string,unknown>,company:CompanyId,page:number):StaffPage {
  if(body.company!==company || body.page!==page || typeof body.total!=='number' || !Number.isSafeInteger(body.total) ||
     body.total<0 || typeof body.pageSize!=='number' || !Number.isSafeInteger(body.pageSize) || body.pageSize<1 ||
     !Array.isArray(body.rows) || body.rows.length>body.pageSize) throw Error('STAFF_DIRECTORY_UNAVAILABLE');
  const rows=body.rows.map(row=>{
    if (!row || typeof row.name!=='string' || typeof row.status!=='string' || typeof row.role!=='string' ||
      typeof row.protected!=='boolean' || (row.active!==null && typeof row.active!=='boolean')) throw Error('STAFF_DIRECTORY_UNAVAILABLE');
    return {
      id:typeof row.id==='string'?row.id:null,name:row.name,role:row.role,active:row.active,status:row.status,protected:row.protected,
      username:typeof row.username==='string'?row.username:'',email:typeof row.email==='string'?row.email:null,
      department:typeof row.department==='string'?row.department:'',
    };
  });
  return {rows,total:body.total,size:body.pageSize,readOnly:typeof body.readOnly==='boolean'?body.readOnly:null};
}

const roleColors={Master:'purple',Admin:'blue',HR:'cyan',Operations:'green',Staff:'warning',review:'muted'} as const;
const directoryOperations=['read','create','edit','delete'] as const;
type ChartRole=keyof typeof roleColors;
function chartRole(row:Entry):ChartRole {
  if(row.protected && row.status!=='Transferred') return 'Master';
  return isEmployeeRole(row.role)?row.role:'review';
}

export default function AgencyAccessWidget({scope,names,language,enabled,action,onAction}:Props) {
  const t=(bn:string,en:string)=>language==='bn'?bn:en;
  const fmt=new Intl.NumberFormat(language==='bn'?'bn-BD':'en-GB');
  const [choice,setChoice]=useState<CompanyId>('alislah');
  const company=scope==='all'?choice:scope;
  const [page,setPage]=useState(1),[revision,setRevision]=useState(0);
  const [searchInput,setSearchInput]=useState(''),[search,setSearch]=useState('');
  const [role,setRole]=useState<EmployeeRole|''>('');
  const [read,setRead]=useState<StaffRead|null>(null);
  const [expanded,setExpanded]=useState<{data:StaffPage;index:number}|null>(null);
  const params=new URLSearchParams({company,page:String(page)});
  if(search) params.set('search',search);
  if(role) params.set('role',role);
  const query=params.toString();
  const key=query+':'+revision;

  useEffect(()=>{
    if(!enabled) return;
    const controller=new AbortController();
    async function load() {
      try {
        const response=await fetch('/api/admin/staff?'+query,{
          cache:'no-store',credentials:'same-origin',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)]),
        });
        if(response.status===401 || response.status===403) {
          if(!controller.signal.aborted) setRead({key,data:null,error:response.status===401?'session':'denied'});
          return;
        }
        if (!response.ok) throw Error('STAFF_DIRECTORY_UNAVAILABLE');
        const data=readPage(await response.json(),company,page);
        if (!controller.signal.aborted) setRead({key,data});
      } catch {if(!controller.signal.aborted) setRead({key,data:null,error:'unavailable'});}
    }
    void load();return ()=>controller.abort();
  },[company,page,query,enabled,key]);

  const current=enabled && read?.key===key?read:null;
  const data=current?.data;
  const missing=enabled&&!current?'…':'—';
  const count=(value:number|undefined)=>typeof value==='number'?fmt.format(value):missing;
  const directory='/admin/staff?company='+company;
  const pageCount=data?Math.max(1,Math.ceil(data.total/data.size)):1;
  const roleLabel=(value:ChartRole)=>employeeRoleLabel(value,value==='Master',language);
  const distribution=new Map<ChartRole,number>();
  for(const row of data?.rows??[]) {
    const id=chartRole(row);
    distribution.set(id,(distribution.get(id)??0)+1);
  }
  const segments=Object.entries(roleColors).flatMap(([id,color])=>{
    const value=distribution.get(id as ChartRole);
    return value?[{label:roleLabel(id as ChartRole),value,color:'var(--agency-'+color+')'}]:[];
  });
  const allowedOperations=data?.readOnly==null?undefined:data.readOnly?1:directoryOperations.length;
  const canFilter=enabled&&current?.error!=='denied'&&current?.error!=='session';
  const agencyField=scope==='all'?<label>{t('এজেন্সি','Agency')}
    <select value={company} onChange={event=>{setChoice(event.target.value as CompanyId);setPage(1);}}>
      {Object.entries(names).map(([id,name])=><option key={id} value={id}>{name}</option>)}
    </select></label>:<strong>{names[company]}</strong>;
  const directoryLink=data&&<a className={shared.secondary} href={directory+(action==='roles'?'&manage=role':action==='permissions'?'&manage=access':'')}>
    {t('কর্মী তালিকা খুলুন','Open staff directory')}<ArrowUpRight size={14} aria-hidden="true"/></a>;
  const tabs=[
    {id:'users',label:t('ব্যবহারকারী','Users'),icon:Users},
    {id:'roles',label:t('ভূমিকা','Roles'),icon:UserCog},
    {id:'permissions',label:t('অনুমতি','Permissions'),icon:KeyRound},
    {id:'approvals',label:t('অনুমোদন','Approvals'),icon:ShieldCheck},
  ] as const;

  const availability=!enabled?<p className={s.muted}>{t('এই প্রিভিউতে কর্মীর রেকর্ড দেখানো হয় না।','Staff records are unavailable in this preview.')}</p>
    :!current?<p role="status" className={s.muted}>{t('কর্মীর তথ্য লোড হচ্ছে…','Loading staff records…')}</p>
    :current.error==='session'?<p role="alert">{t('কর্মী দেখতে মাস্টার অ্যাকাউন্টে আবার সাইন ইন করুন।','Sign in to the Master account again to view staff records.')}</p>
    :current.error==='denied'?<p role="alert">{t('এই এজেন্সির কর্মীর তথ্য দেখার অনুমতি নেই।','Permission denied for this agency’s staff records.')}</p>
    :!data?<div className={shared.dataState} role="alert"><span>{t('কর্মীর তথ্য পাওয়া যায়নি।','Staff records are unavailable.')}</span>
      <button type="button" onClick={()=>setRevision(n=>n+1)}>{t('আবার চেষ্টা','Retry')}</button></div>:null;

  const donut=<PremiumPanel title={t('ভূমিকা অনুযায়ী ব্যবহারকারী','Users by role')} icon={Users}>
    <PremiumDonut segments={segments} value={count(data?.rows.length)}
      caption={t('এই পৃষ্ঠায় ব্যবহারকারী','Users on this page')} emptyLabel={data?t('এই পৃষ্ঠায় কোনো কর্মী নেই।','No users on this page.'):
        t('ভূমিকার হিসাব পাওয়া যায়নি।','Role counts unavailable.')}/>
  </PremiumPanel>;

  const permissions=<PremiumPanel title={t('রোল ও অনুমতির তালিকা','Role & permission matrix')} icon={KeyRound}>
    <p className={s.muted}>{t('মাস্টার কর্মী তালিকা','Master staff directory')}</p>
    <div className={s.scroll}><table className={s.table+' '+s.matrix}><thead><tr><th>{t('রোল','Role')}</th>
      {[t('দেখা','View'),t('তৈরি','Create'),t('সম্পাদনা','Edit'),t('মুছুন','Delete')].map(label=><th scope="col" key={label}>{label}</th>)}
    </tr></thead><tbody>{(['Master',...employeeRoles] as const).map(id=><tr key={id}>
      <th scope="row">{roleLabel(id)}</th>{directoryOperations.map(operation=>{
        // Every read and write on /api/admin/staff requires a verified Master grant.
        const allowed=id==='Master' && Boolean(data) && (operation==='read'||data?.readOnly===false);
        const unknown=id==='Master' && (!data||(operation!=='read'&&data.readOnly==null));
        const label=unknown?t('অনুমতির তথ্য পাওয়া যায়নি','Permission unavailable'):allowed?
          t('অনুমোদিত','Allowed'):t('অনুমতি নেই','Unavailable');
        return <td key={operation} data-permission={unknown?'unknown':allowed?'allowed':'denied'} aria-label={label} title={label}>{allowed?<Check size={15} aria-hidden="true"/>:
          unknown?'?':<Minus size={14} aria-hidden="true"/>}</td>;
      })}</tr>)}</tbody></table></div>
    <p className={s.muted}>{t('লেখার আগে কর্মীর যোগ্যতা যাচাই হয়। সুরক্ষিত মাস্টারের রেকর্ড পরিবর্তন করা যায় না।',
      'Writes require an eligible employee. Protected Master records are read-only.')}</p>
  </PremiumPanel>;

  return <div className={s.widget}>
    <PremiumKpis items={[
      {label:tabs[0].label,value:count(data?.total),icon:Users,hint:(search||role?t('ফিল্টার করা','Filtered')+' · ':'')+names[company],onClick:()=>onAction('users')},
      {label:tabs[1].label,value:fmt.format(employeeRoles.length),icon:UserCog,hint:t('সংজ্ঞায়িত এজেন্সি রোল','Defined agency roles'),onClick:()=>onAction('roles')},
      {label:tabs[2].label,value:count(allowedOperations),icon:KeyRound,hint:t('মাস্টার তালিকার অনুমোদিত কাজ','Available Master directory operations'),onClick:()=>onAction('permissions')},
      {label:tabs[3].label,value:'—',icon:ShieldCheck,hint:t('অপেক্ষমাণ হিসাব অনুপলব্ধ','Pending count unavailable'),onClick:()=>onAction('approvals')},
    ]}/>
    <div className={s.analytics}>{donut}{permissions}</div>
    <PremiumTabs tabs={tabs} value={action} onChange={onAction} label={t('অ্যাক্সেস ও অনুমতি','Access & permissions')} idPrefix="agency-access"/>
    <div role="tabpanel" id={'agency-access-panel-'+action} aria-labelledby={'agency-access-tab-'+action} className={s.section}>
      {(action==='roles'||action==='permissions')&&<div className={s.controls}>{agencyField}{directoryLink}</div>}
      {action==='users'&&<div className={s.section}>
          {canFilter?<form className={s.controls+' '+s.filters} role="search"
            aria-label={t('কর্মী তালিকায় খুঁজুন','Search staff directory')} onSubmit={event=>{event.preventDefault();setSearch(searchInput.trim());setPage(1);}}>
            <label>{t('কর্মী খুঁজুন','Find user')}<input type="search" maxLength={80} value={searchInput}
              placeholder={t('নাম, ইউজারনেম বা ইমেইল','Name, username or email')} onChange={event=>setSearchInput(event.target.value)}/></label>
            {agencyField}
            <label>{t('রোল','Role')}<select value={role} onChange={event=>{
              const value=event.target.value;
              if(value===''||isEmployeeRole(value)){setRole(value);setPage(1);}
            }}><option value="">{t('সব রোল','All roles')}</option>
              {employeeRoles.map(value=><option key={value} value={value}>{roleLabel(value)}</option>)}
            </select></label>
            <button type="submit" className={shared.secondary}>{t('খুঁজুন','Search')}</button>
            {(search||searchInput||role)&&<button type="button" className={shared.secondary} onClick={()=>{
              setSearchInput('');setSearch('');setRole('');setPage(1);
            }}>{t('ফিল্টার মুছুন','Clear filters')}</button>}
          </form>:<div className={s.controls}>{agencyField}</div>}
          {availability}
          {data && (!data.rows.length?<p className={s.muted} role="status">{search||role?
            t('এই ফিল্টারে কোনো কর্মী পাওয়া যায়নি।','No staff records match these filters.'):
            t('এই পৃষ্ঠায় কোনো কর্মী নেই।','No staff records on this page.')}</p>:
            <div className={s.scroll+' '+s.userList}><table className={s.table} aria-label={t('ব্যবহারকারীর তালিকা','User directory')}><thead><tr>
              <th>{t('নাম','Name')}</th><th>{t('ইউজারনেম / ইমেইল','Username / Email')}</th><th>{t('রোল','Role')}</th><th>{t('এজেন্সি','Agency')}</th><th>{t('স্ট্যাটাস','Status')}</th><th>{t('করণীয়','Action')}</th>
            </tr></thead><tbody>{data.rows.map((row,i)=>{
              const id='agency-access-detail-'+i,open=expanded?.data===data&&expanded.index===i;
              return <Fragment key={row.id??i}><tr><th scope="row"><div className={s.identity}>
                <span className={s.avatar} aria-hidden="true">{Array.from(row.name.trim()||row.username)[0]||'—'}</span>
                <strong>{row.name||'—'}</strong>
              </div></th><td>{row.username||'—'}{row.email&&<small>{row.email}</small>}</td>
              <td><span className={s.badge} data-role={chartRole(row)}>{roleLabel(chartRole(row))}</span></td><td>{names[company]}</td>
              <td><span className={s.badge} data-status={row.status}>{row.status||'—'}</span></td>
              <td><button className={s.tableAction} type="button" aria-label={t('বিবরণ দেখুন','View details')+' · '+(row.name||row.username)}
                aria-expanded={open} aria-controls={open?id:undefined} onClick={()=>setExpanded(open?null:{data,index:i})}><Eye size={16} aria-hidden="true"/></button></td></tr>
              {open&&<tr id={id}><td colSpan={6}><strong>{row.name||row.username||'—'}</strong><dl className={s.facts}>
                <div><dt>{t('এজেন্সি','Agency')}</dt><dd>{names[company]}</dd></div><div><dt>{t('বিভাগ','Department')}</dt><dd>{row.department||'—'}</dd></div>
                <div><dt>{t('লগইন অ্যাক্সেস','Login access')}</dt><dd>{row.active===null?'—':row.active?t('চালু','Enabled'):t('বন্ধ','Disabled')}</dd></div>
                <div><dt>{t('ভূমিকা','Role')}</dt><dd>{roleLabel(chartRole(row))}</dd></div></dl></td></tr>}</Fragment>;
            })}</tbody></table></div>)}
          {data&&<div className={s.paging}><span>{fmt.format(data.total)} {t('মিলে যাওয়া রেকর্ড','matching records')}</span>
            {pageCount>1&&<><button className={shared.secondary} type="button" disabled={page<=1} onClick={()=>setPage(n=>n-1)}>{t('আগের পৃষ্ঠা','Previous')}</button>
              <span>{fmt.format(page)} / {fmt.format(pageCount)}</span><button className={shared.secondary} type="button" disabled={page>=pageCount}
                onClick={()=>setPage(n=>n+1)}>{t('পরের পৃষ্ঠা','Next')}</button></>}{directoryLink}</div>}
      </div>}
      {action==='roles'&&<>{availability}
        <PremiumPanel title={t('এজেন্সির স্টাফ রোল','Agency staff roles')} icon={UserCog}>
          <dl className={s.facts}>{employeeRoles.map(id=><div key={id}><dt>{roleLabel(id)}</dt><dd>{employeeRoleDescription(id,language)}</dd></div>)}</dl>
        </PremiumPanel></>}
      {action==='permissions'&&<>{availability}{data&&<PremiumPanel title={t('বর্তমান মাস্টার অ্যাক্সেস','Current Master access')} icon={KeyRound}>
        <dl className={s.facts}><div><dt>{t('কর্মী তালিকা','Staff directory')}</dt><dd>{t('পড়া যাচ্ছে','Readable')}</dd></div>
          <div><dt>{t('অ্যাকাউন্ট ও রোল পরিবর্তন','Account and role changes')}</dt><dd>{data.readOnly===null?'—':data.readOnly?
            t('শুধু পড়া যায়','Read-only'):t('যোগ্য কর্মীর জন্য উপলব্ধ','Available for eligible staff')}</dd></div></dl>
      </PremiumPanel>}</>}
      {action==='approvals'&&<PremiumPanel title={t('অনুমোদনের অপেক্ষায়','Pending approvals')} icon={ShieldCheck}>
        <p className={s.muted}>{t('কর্মী তালিকায় অপেক্ষমাণ অনুমোদনের সারি বা সংখ্যা প্রকাশিত হয় না।','The staff directory does not publish a queue or count of pending approvals.')}</p>
      </PremiumPanel>}
    </div>
  </div>;
}
