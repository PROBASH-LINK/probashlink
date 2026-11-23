import Link from 'next/link';
import {reviewStaffHref,type AgencyReview} from '@/lib/marketplace/organization-review';
import s from './organization-factory.module.css';

const labels={
  'approval-pending':'অনুমোদনের অপেক্ষায় · Approval pending',
  'setup-required':'প্রতিষ্ঠান সেটআপ প্রয়োজন · Setup required',
  'access-review':'অ্যাক্সেস পর্যালোচনা · Access review',
  unconfirmed:'অবস্থা নিশ্চিত নয় · Status unconfirmed',
};
export default function AgencyReviewList({rows}:{rows:readonly AgencyReview[]}){
  if(!rows.length)return <p role="status">এই তালিকায় কোনো এজেন্সি নেই। · No agencies in this list.</p>;
  const flag=(value:boolean|null)=>value===null?'অনিশ্চিত · Unknown':value?'হ্যাঁ · Yes':'না · No';
  return <ul className={s.list}>{rows.map(row=>{
    const staff=reviewStaffHref(row);
    return <li key={row.id} className={s.card}>
      <h2>{row.name||row.id}</h2><p>{row.id}</p><strong>{labels[row.stage]}</strong>
      <dl><div><dt>Approval</dt><dd>{flag(row.approved)}</dd></div><div><dt>Public directory</dt><dd>{flag(row.published)}</dd></div><div><dt>Receiving inquiries</dt><dd>{flag(row.receiving)}</dd></div></dl>
      {row.stage==='approval-pending'&&<p>নিবন্ধন সম্পন্ন; অনুমোদন এখনও বাকি। অনুমোদন বা এজেন্সি চালু করার action এখানে সক্রিয় নয়। · Registration is recorded; administrative approval is still required.</p>}
      {row.stage==='setup-required'&&<p>এই এজেন্সির workspace, organization membership ও অনুমোদিত onboarding সংযোগ এখনও প্রস্তুত নয়। · A catalogue entry does not create workspace access.</p>}
      {row.stage==='unconfirmed'&&<p>অসম্পূর্ণ অবস্থা থেকে approval বা access ধরে নেওয়া হবে না। · Refresh and verify the registry before continuing.</p>}
      {staff&&<><p>আগের Staff Access workflow-তে অনুমোদিত ব্যবহারকারীর membership/invitation যাচাই করুন। এটি কাউকে access দেয় না এবং নতুন invitation পাঠায় না।</p><Link href={staff}>Staff Access পর্যালোচনা · Review Staff Access</Link></>}
    </li>;
  })}</ul>;
}
