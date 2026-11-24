import type {TargetRole} from '@/lib/access-control/registry';
import {text,type Language} from './presentation';
import s from './workflow.module.css';

export function SourceNavigation({role,agency,permissions,language}:{role:TargetRole;agency:string|null;permissions:readonly string[];language:Language}){
  const links:{label:string;href:string}[]=[];
  const link=(label:string,path:string,params:Record<string,string>)=>links.push({label,href:path+'?'+new URLSearchParams(params)});
  if(agency){
    if(role==='operations_staff'&&permissions.includes('document.view'))link(text(language,['Document availability','নথির প্রাপ্যতা']),'/staff-dashboard',{role,agency,section:'documents'});
    if(role==='finance_staff'&&permissions.includes('finance.receipt.view'))link(text(language,['Money receipts','মানি রসিদ']),'/staff-dashboard',{role,agency,section:'receipts'});
    if(role==='marketing_staff'){
      if(permissions.includes('lead.view'))link(text(language,['Lead follow-up','লিড ফলোআপ']),'/marketing-dashboard',{agency,section:'leads'});
      if(permissions.includes('inquiry.view'))link(text(language,['Inquiry handling','ইনকোয়ারি পরিচালনা']),'/marketing-dashboard',{agency,section:'inquiries'});
    }
    if(role==='agency_admin'&&permissions.includes('staff.access.revoke'))link(text(language,['Staff access management','কর্মীর প্রবেশাধিকার পরিচালনা']),'/agency-admin',{agency,section:'staff'});
  }
  if(role==='master_admin')link(text(language,['Agency access & suspension','এজেন্সির প্রবেশাধিকার ও স্থগিতাদেশ']),'/admin',{section:'agencies'});
  if(permissions.includes('audit.view'))link(text(language,['Audit Center','অডিট কেন্দ্র']),'/audit-center',{role,...(agency?{agency}:{})});
  return links.length?<nav className={s.links} aria-label={text(language,['Related workspaces','সংশ্লিষ্ট কর্মক্ষেত্র'])}>{links.map(item=><a key={item.href} href={item.href}>{item.label}</a>)}</nav>:null;
}
