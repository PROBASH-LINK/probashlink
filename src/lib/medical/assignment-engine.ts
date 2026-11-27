import {adjacentDistricts,adjacentDivisions} from './assignment-geography';
import {partnerDistricts,partnerUpazilas} from './partner-geography';
import {partnerAssignable,partnerQualityEvidence,type PartnerProfile} from './partner-registry';
import {assignmentCheck,type AssignmentPolicy,type RankedCandidate,type RoutingOrder,type RuleWeights} from './assignment-types';

export function validateRoutingPolicy(p:AssignmentPolicy){
  assignmentCheck(p && /^[\w.-]{1,80}$/.test(p.version) && ['geography','capacity','performance','reliability','quality'].every(
    k=>Number.isFinite(p.weights[k as keyof RuleWeights])&&p.weights[k as keyof RuleWeights]>=0) &&
    Object.values(p.weights).reduce((a,b)=>a+b,0)===100);
  assignmentCheck([p.offerMinutes,p.reminderMinutes,p.taskMinutes,p.escalationMinutes,p.maxAttempts].every(v=>Number.isSafeInteger(v)&&v>0) &&
    p.reminderMinutes<p.offerMinutes && Number.isSafeInteger(p.cooldownMinutes)&&p.cooldownMinutes>=0 &&
    p.maxAttempts<=100 && Number.isSafeInteger(p.feeMinor)&&p.feeMinor>=0&&p.feeMinor<=50000);
}
export function routingEligible(order:RoutingOrder,p:AssignmentPolicy):boolean{
  return !!order.id && !!order.owner && !!order.organization && order.consented && !order.cancelled &&
    !!order.contact?.name.trim() && !!order.contact.mobile.trim() && !!order.capability &&
    partnerDistricts.some(g=>g.district===order.district&&g.division===order.division) &&
    partnerUpazilas[order.district]?.includes(order.upazila)===true &&
    (!p.prepaidServices.includes(order.capability)||order.paid);
}
export function geographicStage(o:RoutingOrder,p:PartnerProfile):number{
  if(o.district===p.district)return o.upazila===p.upazila?1:2;
  if(adjacentDistricts[o.district]?.includes(p.district))return 3;
  if(o.division===p.division)return 4;
  if(adjacentDivisions[o.division]?.includes(p.division))return 5;
  return 6;
}
export function rankPartners(o:RoutingOrder,profiles:readonly PartnerProfile[],reserved:ReadonlyMap<string,number>,exhausted:ReadonlySet<string>,
  policy:AssignmentPolicy,now:number,responseHistory:ReadonlyMap<string,{responded:number;resolved:number}>=new Map(), firstTierOnly=false):RankedCandidate[]{
  if(!routingEligible(o,policy)||!o.capability)return [];
  const results:RankedCandidate[]=[];
  const seen=new Set<string>();
  for(const stage of [1,2,3,4,5,6]) {
  for(const p of profiles){
    if(geographicStage(o,p)!==stage)continue;
    const id=p.partnerId;
    if(!id||seen.has(id)||exhausted.has(id))continue;
    seen.add(id);
    const held=reserved.get(id)??0;
    // Coverage is an explicit service-delivery boundary, even for a single nationwide candidate.
    if(!partnerAssignable(p,o.capability,o.district,held+1,now) ||
       !p.capabilities.includes('document_collection'))continue;
    const quality=partnerQualityEvidence(p);
    const performance=quality.completed>0?quality.metDeadline/quality.completed:null;
    const responses=responseHistory.get(id);
    // Pending offers and tasks are not failed outcomes. Only resolved offers
    // establish response reliability; a deliberate reply may be a decline.
    const reliability=responses && responses.resolved>0?responses.responded/responses.resolved:null;
    const availableSlots=p.availability.capacity-held-p.tasks.filter(t=>t.status!=='complete').length;
    const factors:RuleWeights={geography:(7-stage)/6,capacity:availableSlots/p.availability.capacity,performance:performance??0.5,
      reliability:reliability??0.5,quality:0.5};
    const score=Math.round((Object.keys(factors) as (keyof RuleWeights)[]).reduce((sum,k)=>sum+policy.weights[k]*factors[k],0)*10000)/10000;
    results.push({partnerId:id,stage,availableSlots,score,factors,missingMetrics:[
      ...(performance===null?['performance']:[]),...(reliability===null?['reliability']:[]),'quality',
    ]});
  }
    if(firstTierOnly && results.length)break;
  }
  return results.sort((a,b)=>a.stage-b.stage||b.score-a.score||(a.partnerId<b.partnerId?-1:a.partnerId>b.partnerId?1:0));
}
