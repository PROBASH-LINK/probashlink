'use client';
import CompanyAdminShell from './CompanyAdminShell';
import PaidServicesWorkspace from '@/components/paid-services/PaidServicesWorkspace';
export default function CompanyPaidServicesPreview(){return <CompanyAdminShell company="alislah" profile={{id:'preview',name:'Sample Admin',username:'sample-admin',role:'Admin'}} counts={{unread:0,overdue:0,newLeads:0,groupUnread:0,total:0}} activePage="services" onSignOut={()=>{}}><PaidServicesWorkspace company="alislah" preview previewRole="Admin"/></CompanyAdminShell>;}
