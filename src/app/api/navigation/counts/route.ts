import {isCompanyId,isIsolatedCompanyId,companyFunctionUrl} from '@/lib/companies/catalog';
import {createDashboardReader} from '@/lib/security/dashboard-reader';
import {requireCompanyAccess} from '@/lib/companies/access';
import {readThawabetReport} from '@/lib/companies/report-gateway';
import {requireCompanyWorkspaces} from '@/lib/companies/server-config';
import {accessFailure,AccessError} from '@/lib/security/access';
import {privateHeaders} from '@/lib/security/http';
export const dynamic='force-dynamic';
function checked(value:unknown):number {if(!Number.isSafeInteger(value)||Number(value)<0)throw Error('COUNT_UNAVAILABLE');return Number(value);}
export async function GET(request:Request){
 try{
  const query=new URL(request.url).searchParams,company=query.get('company'),country=query.get('country')||'Saudi Arabia';
  if(!isCompanyId(company)||country.length>100||/[\u0000-\u001f]/.test(country))throw new AccessError(400,'INVALID_FILTER');
  let passportsThisMonth:number|null=null,receiptsPending:number|null=null;
  if(isIsolatedCompanyId(company)){
   const actor=await requireCompanyAccess(company,request);requireCompanyWorkspaces();
   const {data:{session},error}=await actor.supabase.auth.getSession();
   if(error||!session||session.user.id!==actor.user.id)throw new AccessError(401,'SIGN_IN_REQUIRED');
   const token=session.access_token;
   const results=await Promise.allSettled([
    (async()=>{const response=await fetch(`${companyFunctionUrl(company,'workspace')}?view=passports&page=0`,{headers:{Authorization:`Bearer ${token}`},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(25000)});if(!response.ok)throw Error('COUNT_UNAVAILABLE');const data=await response.json();if(data.company!==company)throw Error('COUNT_UNAVAILABLE');return checked(data.stats?.currentMonth);})(),
    ['owner','admin'].includes(actor.companyRole)?readThawabetReport(token,fetch,company).then(data=>checked(data.receiptsByStatus.find(row=>row.label==='Pending')?.count??0)):Promise.resolve(null),
   ]);
   if(results[0].status==='fulfilled')passportsThisMonth=results[0].value;
   if(results[1].status==='fulfilled')receiptsPending=results[1].value;
  }else{
   const read=await createDashboardReader(request);
   const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Dhaka',year:'numeric',month:'2-digit'}).formatToParts(new Date());
   const year=Number(parts.find(p=>p.type==='year')!.value),month=Number(parts.find(p=>p.type==='month')!.value);
   const start=`${year}-${String(month).padStart(2,'0')}-01`,end=`${month===12?year+1:year}-${String(month===12?1:month+1).padStart(2,'0')}-01`;
   const count=async(table:string,filters:Record<string,string>)=>{const response=await read(table,new URLSearchParams({...filters,select:'id',limit:'1'}),new Headers({Prefer:'count=exact'}),'HEAD');const total=response.headers.get('content-range')?.split('/')[1];if(!total||!/^\d+$/.test(total))throw Error('COUNT_UNAVAILABLE');return checked(Number(total));};
   const results=await Promise.allSettled([
    count('passport_list',{country:'eq.Saudi Arabia',or:'(age.neq.9999,age.is.null)',and:`(date.gte.${start},date.lt.${end})`}),
    count('money_receipts',{country:`eq.${country}`,status:'eq.Pending'}),
   ]);
   if(results[0].status==='fulfilled')passportsThisMonth=results[0].value;
   if(results[1].status==='fulfilled')receiptsPending=results[1].value;
  }
  return Response.json({company,passportsThisMonth,receiptsPending},{headers:privateHeaders});
 }catch(error){return accessFailure(error);}
}
