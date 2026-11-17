'use client';
import MasterStaff from './MasterStaff';
import shellStyles from '@/components/master-dashboard/master-dashboard.module.css';
import type {EmployeeRow,StaffDirectory} from '@/lib/master-staff/model';

const ready={identity_verified:true,setup_complete:true,access_verified:true,ready:true,has_ready_session:true,assignment_ready:true,company_login_observed:true,activation_required:false,effective_ads_enabled:true};
const sample=(id:string,name:string,role:string,patch:Partial<EmployeeRow>={}):EmployeeRow=>({id,name,username:`sample_${id}`,email:`sample-${id}@example.invalid`,phone:'',department:'Operations',role,active:true,on_ad:true,status:'Active',readiness:ready,request_id:null,protected:false,...patch});
const directory:StaffDirectory={company:'alislah',page:1,pageSize:20,total:7,readOnly:true,rows:[
 sample('7','Sample Master','Admin',{protected:true,department:'Management'}),
 sample('101','Sample Company Admin','Admin',{department:'Administration'}),
 sample('102','Sample Accounts','HR',{department:'Accounts',on_ad:true,readiness:{...ready,assignment_ready:false,activation_required:true,effective_ads_enabled:false}}),
 sample('103','Sample IT & Operations','Operations'),
 sample('104','Sample Staff','Staff'),
 sample('105','Sample Setup Pending','Staff',{on_ad:false,status:'Account setup pending',readiness:{...ready,setup_complete:false,ready:false,assignment_ready:false,effective_ads_enabled:false}}),
 sample('106','Sample Access Disabled','Staff',{active:false,status:'Disabled',readiness:{...ready,access_verified:false,ready:false,assignment_ready:false}}),
]};

/** Isolated sample surface: MasterStaff suppresses reads and every mutation when previewData is supplied. */
export default function MasterStaffPreview(){return <div className={shellStyles.shell} style={{padding:20}}><MasterStaff initialCompany="alislah" previewData={directory}/></div>;}
