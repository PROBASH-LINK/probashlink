'use client';

import {useMemo} from 'react';
import MasterControlPreview from '@/components/master-dashboard/MasterControlPreview';
import type {CompanyScope,ControlView} from '@/lib/master-dashboard/control-center';
import MasterRoutingRead from '@/app/admin/lead-routing/MasterRoutingRead';
import styles from '@/components/master-dashboard/master-control-center.module.css';
import {sampleAgencies} from './sample-inquiries';
import {createSampleReportReader} from './sample-report';

type Props = {asOf:string; agency:string; period:'today'|'week'|'all'; channel:string;dashboard?:{view:ControlView;scope:CompanyScope;scenario:string}};

export default function SampleAllAgencies({asOf,agency,period,channel,dashboard}:Props) {
  const sample = useMemo(() => ({
    agencies:sampleAgencies, read:createSampleReportReader(asOf), asOf, period, channel,
  }), [asOf,period,channel]);

  if (dashboard) return <MasterControlPreview {...dashboard} previewPath="/upgrade-preview/all-agencies?dashboard=1"
    leadRouting={<MasterRoutingRead central scope={dashboard.scope} sample={sample}/>}/>;

  return <div className={styles.shell} lang="bn">
    <main className={styles.main} style={{width:'100%'}}>
      <header className={styles.heading}><div>
        <span className={styles.eyebrow}>Master Dashboard · স্থানীয় নমুনা</span>
        <h1>All agencies</h1>
        <p>সময়, এজেন্সি ও চ্যানেল বেছে কোনো সংখ্যায় ক্লিক করলে সেই হিসাবের নমুনা Inquiry-গুলো খুলবে।</p>
      </div></header>
      <MasterRoutingRead central scope={agency} sample={sample}/>
    </main>
  </div>;
}
