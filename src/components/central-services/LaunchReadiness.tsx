import type {CentralConfig} from '@/lib/central-services/contracts';
import {centralLaunchReadiness} from '@/lib/central-services/launch-readiness';
export default function LaunchReadiness({config}:{config:CentralConfig}){
 const state=centralLaunchReadiness(config);
 const names={medical:'মেডিকেল',takamul:'তাকামুল',manpower:'মানপাওয়ার'};
 const items=[
  {label:'অনুমোদিত সার্ভিসের ফি',ready:state.missingRates.length===0,detail:state.missingRates.length?`${state.missingRates.map(id=>names[id]).join(', ')}-এর ফি সংরক্ষণ প্রয়োজন।`:'তিনটি সার্ভিসের হার সংরক্ষিত।'},
  {label:'মেডিকেল সেন্টার ও যোগাযোগ',ready:state.clinic,detail:'সেন্টারের নাম, ঠিকানা, রিপোর্টিং নির্দেশনা ও অফিসের যোগাযোগের তথ্য প্রয়োজন।'},
  {label:'পাসপোর্ট কপি গ্রহণের WhatsApp',ready:state.destination,detail:'গন্তব্য নির্ধারণের পর অনুমোদিত গ্রহণকারীর কাছে পৌঁছানো আলাদাভাবে যাচাই করতে হবে।'},
  {label:'সার্ভিসে নতুন আবেদন',ready:state.serviceEnabled,detail:'ফি ও প্রয়োজনীয় সংযোগ প্রস্তুত হলে সংশ্লিষ্ট অফিসে চালু হবে।'},
  {label:'কাজের ধাপে ফি ও কপি যাচাই',ready:state.enforcementEnabled,detail:'চালু হলে নির্ধারিত ধাপের শর্ত সার্ভারে প্রয়োগ হবে।'},
  {label:'স্বয়ংক্রিয় কপি পাঠানো',ready:state.dispatchEnabled,detail:'গন্তব্য ও প্রেরক যাচাই সম্পন্ন হলে চালু হবে।'},
 ];
 return <section aria-label="সার্ভিস চালুর প্রস্তুতি" className="rounded-2xl border border-line-gray-200 bg-surface-white p-5 my-4">
  <h2 className="font-bold text-lg">সার্ভিস চালুর প্রস্তুতি</h2>
  <p className="text-sm text-ink-gray-600 mt-1">{state.configurationComplete?'প্রয়োজনীয় তথ্য সংরক্ষিত; চালু করার অবস্থা ও ব্যবহারিক যাচাই দেখুন।':'নিচের অসম্পূর্ণ তথ্যগুলো পূরণ করুন। প্রতিটি অফিসের সেটআপ আলাদা।'}</p>
  <ol className="grid gap-3 md:grid-cols-2 mt-4">{items.map(item=><li key={item.label} className="rounded-xl border border-line-gray-100 p-3"><strong>{item.label}</strong><p className="text-sm mt-1">{item.ready?'✓ সংরক্ষিত / চালু':'○ বাকি / বন্ধ'}</p><p className="text-sm text-ink-gray-600 mt-1">{item.detail}</p></li>)}</ol>
  <p className="text-sm mt-4">শেষ যাচাই: নিজের অফিসে আবেদন → ফি জমার প্রমাণ → মাস্টার যাচাই → নির্ধারিত গ্রহণকারীর কাছে কপি পৌঁছানো। শুধু সংযোগ সংরক্ষিত থাকলেই এই ব্যবহারিক পরীক্ষা সম্পন্ন ধরা হবে না।</p>
 </section>;
}
