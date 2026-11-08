import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders} from '@/lib/security/http';
import {teamRpc} from '@/lib/live-chat/team-server';
export async function GET(request:Request){
 try{
  const country=new URL(request.url).searchParams.get('country')||null;
  if(country&&(country.length>100||/[\u0000-\u001f]/.test(country)))throw new AccessError(400,'INVALID_COUNTRY');
  return Response.json(await teamRpc(request,'counts',{p_country:country}),{headers:privateHeaders});
 }catch(error){return accessFailure(error);}
}
