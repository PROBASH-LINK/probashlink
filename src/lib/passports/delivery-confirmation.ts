import type {SupabaseClient} from '@supabase/supabase-js';
import {isSupportedCountry} from '@/lib/finance/country-scope';

/** Confirm the exact row after a conditional write; an HTTP response alone is not a saved delivery. */
export async function confirmWorkflowDelivery(client:Pick<SupabaseClient,'from'>,expected:{id:number;country:string;status:string|null}) {
  if(!Number.isSafeInteger(expected.id)||expected.id<1||!isSupportedCountry(expected.country)||!(expected.status===null||typeof expected.status==='string'))throw new Error('ডেলিভারির রেকর্ড যাচাই করা যায়নি। তালিকা আবার খুলুন।');
  let query=client.from('passport_list').update({status:'Delivered'}).eq('id',expected.id).eq('country',expected.country);
  query=expected.status===null?query.is('status',null):query.eq('status',expected.status);
  const {data,error}=await query.select('id,status,country');
  if(error||!Array.isArray(data)||data.length!==1||String(data[0].id)!==String(expected.id)||data[0].country!==expected.country||data[0].status!=='Delivered')throw new Error('ডেলিভারি সংরক্ষণ নিশ্চিত হয়নি। রেকর্ড বা অনুমতি বদলেছে কি না যাচাই করে আবার চেষ্টা করুন।');
  return data[0];
}
