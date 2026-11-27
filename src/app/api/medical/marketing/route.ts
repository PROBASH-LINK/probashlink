import {AccessError} from '@/lib/security/access';
import {privateHeaders,readJson} from '@/lib/security/http';
import {customerPreviewDirectory} from '@/lib/medical/customer-order-directory';
import {CommunicationError} from '@/lib/medical/communication-policy';
import {createMedicalCommunicationStore} from '@/lib/medical/communication-store';
import {createMedicalMarketingStore} from '@/lib/medical/marketing-store';
import {isMedicalMarketingSection,type MedicalMarketingSection} from '@/lib/medical/marketing-preview';
import {endMedicalMarketingSession,marketingActor,MarketingSessionError,medicalMarketingHost,startMedicalMarketingSession} from '@/lib/medical/marketing-session';
import {MarketingError,type MarketingSection} from '@/lib/medical/marketing-types';

export const runtime='nodejs';
export const dynamic='force-dynamic';

function json(body:unknown,status=200,cookie?:string) {
  const headers = new Headers(privateHeaders);
  if(cookie) headers.set('Set-Cookie',cookie);
  return Response.json(body,{status,headers});
}
function failure(error:unknown) {
  if (error instanceof MarketingSessionError || error instanceof AccessError) {
    return json({error:error.code.toLowerCase()},error.status);
  }
  if (error instanceof MarketingError) {
    return json({error:error.code},{invalid_input:400,forbidden:403,not_found:404,conflict:409}[error.code]);
  }
  if(error instanceof CommunicationError) return json({error:error.code},error.status);
  return json({error:'preview_unavailable'},503);
}
function communication(section:MedicalMarketingSection) {
  return section==='routing'||section==='automation'||section==='complaints'?section:null;
}
function marketingSection(section:MedicalMarketingSection) {
  return section.replaceAll('-','_') as MarketingSection;
}
function sectionView(request:Request,section:MedicalMarketingSection) {
  const actor=marketingActor(request);
  const directory=customerPreviewDirectory();
  const channel=communication(section);
  const workspace=channel?createMedicalCommunicationStore(directory).view(actor,channel):
    createMedicalMarketingStore(directory).view(actor,marketingSection(section));
  return {role:actor.role,workspace};
}
function exact(input:Record<string,unknown>,...fields:string[]) {
  if (Object.keys(input).length!==fields.length||!fields.every(key=>Object.hasOwn(input,key))) {
    throw new MarketingError('invalid_input');
  }
}
const communicationActions = {
  routing:['route','simulate_inbound'],
  automation:['simulate_inbound','queue_notice','process','simulate_delivery','sync_sources','configure_policy'],
  complaints:['simulate_inbound','complaint'],
};
const sectionActions:Partial<Record<MarketingSection,readonly string[]>> = {
  customer_campaigns:['campaign.create'],
  partner_campaigns:['campaign.create'],
  campaigns:['campaign.create','campaign.review'],
  content:['content.create','content.review'],
  budget:['budget.propose','budget.review'],
  leads:['lead.create','lead.consent','lead.link'],
};

export async function GET(request:Request) {
  try {
    medicalMarketingHost(request);
    const params=new URL(request.url).searchParams;
    const section=params.get('view');
    if(params.size!==1) throw new MarketingError('invalid_input');
    if(section==='session') return json({role:marketingActor(request).role});
    if(!isMedicalMarketingSection(section)) throw new MarketingError('invalid_input');
    return json(sectionView(request,section));
  }catch(error){return failure(error);}
}
export async function POST(request:Request) {
  try {
    medicalMarketingHost(request);
    if(new URL(request.url).search) throw new MarketingError('invalid_input');
    const body = await readJson(request,4096);
    if(body.action==='start'){
      exact(body,'action','code');
      return json({active:true},200,startMedicalMarketingSession(request,body.code));
    }
    const actor=marketingActor(request);
    if(body.action==='end'){
      exact(body,'action');
      return json({active:false},200,endMedicalMarketingSession(request));
    }
    exact(body,'section','command');
    const {section,command}=body;
    if(!isMedicalMarketingSection(section)||!command||typeof command!=='object'||Array.isArray(command)) {
      throw new MarketingError('invalid_input');
    }
    const input=command as Record<string,unknown>;
    const action=typeof input.action==='string'?input.action:'';
    const directory=customerPreviewDirectory(),channel=communication(section);
    if(channel){
      if(!communicationActions[channel].includes(action)||(actor.role==='marketing'&&action!=='route')) throw new MarketingError('forbidden');
      return json({result:await createMedicalCommunicationStore(directory).command(actor,input)});
    }
    if(!sectionActions[marketingSection(section)]?.includes(action) ||
      (section==='customer-campaigns'&&input.stream!=='customer') ||
      (section==='partner-campaigns'&&input.stream!=='partner')) throw new MarketingError('forbidden');
    return json({result:await createMedicalMarketingStore(directory).command(actor,input)});
  }catch(error){return failure(error);}
}
