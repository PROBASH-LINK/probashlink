import {dateInDhaka, type InquiryRow} from '@/lib/lead-routing/master-communication-report';

export const sampleAgencies = [
  {id:'alislah',name:'AL ISLAH'},
  {id:'thawabet',name:'THAWABET'},
  {id:'srp',name:'SRP INTERNATIONAL'},
  {id:'mahmuda',name:'MAHMUDA GLOBAL'},
  {id:'ayman',name:'FLY AYMAN'},
] as const;

type Agency = typeof sampleAgencies[number]['id'];
const staffNames: Record<Agency, [string,string]> = {
  alislah:['তনিমা','শোভন'], thawabet:['জুঁই','তূর্য'], srp:['অনন্যা','প্রান্ত'],
  mahmuda:['তিথি','সায়ন'], ayman:['ঋতু','নয়ন'],
};
const topics = {
  hotel:['সৌদি আরব','হোটেল কর্মী','হোটেলে কাজের আবেদন'],
  warehouse:['মালয়েশিয়া','ওয়্যারহাউস কর্মী','ওয়্যারহাউসের কাজের কাগজপত্র'],
  electrician:['কাতার','ইলেকট্রিশিয়ান','ইলেকট্রিশিয়ানের কাজের যোগ্যতা'],
  driver:['সৌদি আরব','চালক','চালকের লাইসেন্স ও আবেদন'],
  retail:['সংযুক্ত আরব আমিরাত','বিক্রয়কর্মী','বিক্রয়কর্মীর সাক্ষাৎকার'],
} as const;

type Scenario = 'ai'|'pending_ai'|'pending_staff'|'requested'|'accepted'|'answered'|'customer_replied'|'completed'|'closed';
type Sample = {
  id:string; name:string; agency:Agency; channel:'website'|'whatsapp'|'messenger'; topic:keyof typeof topics;
  daysAgo:number; minute:number; state:Scenario; secondStaff?:boolean; reason?:string;
  followup?:'later_today'|'earlier_today'|'yesterday'; unknownFirstTime?:boolean;
};

// Times and people are fictional. Two WhatsApp inquiries for AL ISLAH arrive today,
// a third two days earlier, and a fourth beyond the seven-day window.
const samples: Sample[] = [
  {id:'4201',name:'আরিফ',agency:'alislah',channel:'whatsapp',topic:'hotel',daysAgo:0,minute:510,state:'accepted',followup:'later_today'},
  {id:'4202',name:'সুমাইয়া',agency:'alislah',channel:'whatsapp',topic:'driver',daysAgo:0,minute:610,state:'answered',secondStaff:true},
  {id:'4203',name:'মুনির',agency:'alislah',channel:'whatsapp',topic:'warehouse',daysAgo:2,minute:660,state:'customer_replied',followup:'yesterday'},
  {id:'4204',name:'তনু',agency:'alislah',channel:'whatsapp',topic:'hotel',daysAgo:10,minute:835,state:'closed'},
  {id:'4205',name:'ইমন',agency:'alislah',channel:'website',topic:'electrician',daysAgo:0,minute:565,state:'ai'},
  {id:'4206',name:'রূপা',agency:'thawabet',channel:'messenger',topic:'warehouse',daysAgo:0,minute:480,state:'pending_staff',reason:'staff_off_duty'},
  {id:'4207',name:'সাব্বির',agency:'thawabet',channel:'website',topic:'hotel',daysAgo:1,minute:675,state:'completed'},
  {id:'4208',name:'তানিয়া',agency:'thawabet',channel:'whatsapp',topic:'driver',daysAgo:3,minute:790,state:'answered',followup:'earlier_today'},
  {id:'4209',name:'রাশেদ',agency:'srp',channel:'website',topic:'electrician',daysAgo:0,minute:535,state:'pending_staff',reason:'staff_capacity_full'},
  {id:'4210',name:'দীপ্তি',agency:'srp',channel:'messenger',topic:'hotel',daysAgo:0,minute:700,state:'customer_replied'},
  {id:'4211',name:'জয়',agency:'srp',channel:'whatsapp',topic:'driver',daysAgo:4,minute:805,state:'requested',secondStaff:true},
  {id:'4212',name:'লাবণী',agency:'mahmuda',channel:'messenger',topic:'retail',daysAgo:0,minute:710,state:'accepted'},
  {id:'4213',name:'সজীব',agency:'mahmuda',channel:'website',topic:'hotel',daysAgo:5,minute:745,state:'answered',followup:'later_today'},
  {id:'4214',name:'রুবা',agency:'mahmuda',channel:'whatsapp',topic:'electrician',daysAgo:12,minute:655,state:'closed',unknownFirstTime:true},
  {id:'4215',name:'রিয়াদ',agency:'ayman',channel:'website',topic:'retail',daysAgo:0,minute:595,state:'pending_ai',reason:'topic_not_covered'},
  {id:'4216',name:'নীরা',agency:'ayman',channel:'whatsapp',topic:'hotel',daysAgo:0,minute:690,state:'completed'},
  {id:'4217',name:'সুমন',agency:'ayman',channel:'messenger',topic:'driver',daysAgo:6,minute:720,state:'answered',secondStaff:true,followup:'yesterday'},
];

const minuteMs = 60_000;
const dayMs = 24 * 60 * minuteMs;

export function makeSampleInquiries(asOf:string): InquiryRow[] {
  const now = Date.parse(asOf);
  const today = Date.parse(dateInDhaka(new Date(now))+'T00:00:00+06:00');
  // Before the end of the sample workday, fit today's sequence into the
  // elapsed part of the Dhaka day so no arrival or reply lies in the future.
  const elapsed = now-today;
  const scale = Math.min(1,elapsed/(16*60*minuteMs));
  function event(daysAgo:number, minute:number) {
    return new Date(today-daysAgo*dayMs+minute*minuteMs*(daysAgo===0?scale:1)).toISOString();
  }
  function seconds(from:string,to:string) {
    return Math.floor((Date.parse(to)-Date.parse(from))/1000);
  }

  return samples.map((seed): InquiryRow => {
    const {state,daysAgo,minute,reason} = seed;
    const at = (offset:number) => event(daysAgo,minute+offset);
    const pending = state==='pending_staff'||state==='pending_ai';
    const ai = state==='ai'||state==='pending_ai';
    const requested = state==='requested'||state==='pending_staff';
    const completed = state==='completed'||state==='closed';
    const chatOpen = state!=='closed';
    const hasReply = state==='answered'||state==='customer_replied'||completed;
    const staffIndex = seed.secondStaff?1:0;
    const staff = pending?null:'sample-'+seed.agency+'-'+(staffIndex+1);
    const staffName = pending?null:'নমুনা '+staffNames[seed.agency][staffIndex];
    const receivedAt = at(0);
    const assignedAt = pending?null:at(3);
    const requestedAt = ai?null:at(1);
    const takenAt = requested||ai?null:at(5);
    const firstReplyAt = hasReply&&!seed.unknownFirstTime?at(12):null;
    const lastInboundAt = at(state==='customer_replied'?24:0);
    const firstWaitSeconds = assignedAt&&chatOpen&&!hasReply?seconds(assignedAt,asOf):null;
    let waitingSeconds:number|null = null;
    if (state==='customer_replied') waitingSeconds = seconds(lastInboundAt,asOf);
    else if (state==='pending_staff'&&requestedAt) waitingSeconds = seconds(requestedAt,asOf);
    else if (!pending&&!hasReply) waitingSeconds = firstWaitSeconds;
    let dueAt:string|null = null;
    if (seed.followup==='later_today') dueAt = new Date(Math.floor((now+today+dayMs-1)/2)).toISOString();
    if (seed.followup==='earlier_today') dueAt = new Date(today+Math.floor(elapsed/2)).toISOString();
    if (seed.followup==='yesterday') dueAt = event(1,16*60);
    const [country,work,topic] = topics[seed.topic];
    return {
      id:seed.id,customer:'নমুনা '+seed.name,channel:seed.channel,country,work,topic,service:seed.topic,
      requestedAgency:seed.agency,routingPreference:seed.agency,agency:pending?null:seed.agency,staff,staffName,
      receivedAt,assignedAt,requestedAt,takenAt,takenBy:takenAt?staffName:null,lastInboundAt,firstReplyAt,
      dueAt,completedAt:completed?at(32):null,handover:ai?'ai':requested?'awaiting_staff':'staff_active',
      waitReason:reason??null,lastWaitReason:reason??null,routingBlocker:reason??null,
      routingOptions:reason?[{agency:seed.agency,reason}]:[],
      workStatus:pending?null:completed?'completed':hasReply&&state!=='customer_replied'?'waiting_customer':ai?'new':'in_progress',
      chatOpen,hasStaffReply:hasReply,firstReplyTimeUnknown:Boolean(seed.unknownFirstTime),
      firstReplySeconds:assignedAt&&firstReplyAt?seconds(assignedAt,firstReplyAt):null,firstWaitSeconds,waitingSeconds,
    };
  });
}
