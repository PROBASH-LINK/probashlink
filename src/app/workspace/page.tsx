import type { Metadata } from 'next';
import Link from 'next/link';
import { LayoutGrid } from 'lucide-react';
import s from '../privacy-policy/privacy.module.css';
export const metadata: Metadata = {
 title: {absolute:'Business Workspace · Team operations'},
 description:'A shared management workspace for approved teams at AL ISLAH INTERNATIONAL and Thawabet Recruiting Agency.',
 alternates:{canonical:'https://probashlink.com/workspace'}, icons:{icon:'/workspace-icon.svg'},
 openGraph:{title:'Business Workspace',description:'Company workspaces for conversations, leads and daily operations.',siteName:'Business Workspace',url:'https://probashlink.com/workspace',images:[]},
 twitter:{title:'Business Workspace',description:'Company workspaces for approved teams.',images:[]},
};
export default function WorkspaceHome(){return <main className={s.page} lang="en">
 <header className={s.header}><Link href="/workspace" className={s.brand}><LayoutGrid size={23} aria-hidden="true"/>Business Workspace</Link><Link href="/privacy-policy">Privacy Policy</Link></header>
 <article className={s.article}><div className={s.eyebrow}>ONE WORKSPACE. YOUR BUSINESS.</div><h1>A clear view.<br/>A connected team.</h1><p className={s.intro}>Business Workspace brings customer conversations, leads and daily operations together for approved company teams.</p>
 <div className={s.cards}><section><h2>Customer conversations</h2><p>Work with assigned leads, connected messaging channels and follow-ups.</p></section><section><h2>Company operations</h2><p>Coordinate applicant progress, staff work and authorized business records.</p></section><section><h2>Company-based access</h2><p>Your approved membership and role determine which company records you can access.</p></section><section><h2>Account sign-in</h2><p>Use your registered account, or Google when available. Google provides basic identity information for sign-in, not access to Gmail or Drive.</p></section></div>
 <Link className={s.action} href="/login">Sign in to your workspace</Link>
 <p>Operated by AL ISLAH INTERNATIONAL (RL-1628) for its team and participating company workspaces, including Thawabet Recruiting Agency (RL-1439).</p><p>Read our <Link href="/privacy-policy">Privacy Policy</Link> for how account and workspace information is handled. Contact: <a href="mailto:alwafint@gmail.com">alwafint@gmail.com</a>.</p>
 </article><footer className={s.footer}><Link href="/privacy-policy">Privacy Policy</Link><Link href="/login">Team sign-in</Link></footer>
 </main>;}
