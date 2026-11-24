import {formatCurrencyMinor} from '@/lib/company-finance/report-amounts';
import type {ClosingFinanceSummary} from '@/lib/company-finance/closing-summary';
import css from '@/components/mahmuda-finance/finance.module.css';

export default function FinanceLedgerSummary({summary,language}:{summary:ClosingFinanceSummary;language:string}) {
  const t=(bn:string,en:string)=>language==='en'?en:bn;
  const count=new Intl.NumberFormat(language==='en'?'en-GB':'bn-BD');
  const money=(minor:string,currency:string)=>formatCurrencyMinor(BigInt(minor),currency,language);
  const {packageBuckets,receipts}=summary;
  const completeReceipts=receipts && receipts.unresolvedCountryCount===0 && receipts.unresolvedStatusCount===0;
  const emptyReceipt=receipts?.buckets.find(bucket=>bucket.count===0);
  const emptyPackage=summary.passports===0&&summary.currencyStatus==='verified'&&summary.currency
    ?[{currency:summary.currency,amountMinor:'0',paidMinor:'0',dueMinor:'0',count:0}]:[];
  return <>
    <section aria-label={t('প্যাকেজের হিসাব','Package balances')}>
      <h3>{t('প্যাকেজের হিসাব','Package balances')}</h3>
      <p>{t('পাসপোর্ট','Passports')} · {count.format(summary.passports)}</p>
      {summary.passports===0&&!emptyPackage.length&&<p>{t('এই দেশে প্যাকেজের রেকর্ড নেই। প্যাকেজের মুদ্রা নিশ্চিত হয়নি।','No package records for this country. Package currency is unverified.')}</p>}
      {(packageBuckets.length?packageBuckets:emptyPackage).map(bucket=><div key={bucket.currency}>
        <p>{bucket.currency} · {count.format(bucket.count)} {t('পাসপোর্ট','passports')}</p>
        <div className={css.metrics}>{([
          [t('প্যাকেজের বিল','Package billed'),bucket.amountMinor],
          [t('প্যাকেজে নথিভুক্ত আদায়','Recorded package collection'),bucket.paidMinor],
          [t('নথিভুক্ত বকেয়া','Recorded outstanding'),bucket.dueMinor],
        ] as const).map(([label,minor])=><article className={css.metric} key={label}><p>{label}</p><strong>{money(minor,bucket.currency)}</strong></article>)}</div>
      </div>)}
      {summary.unknownPackageCount>0&&<p className={css.warning}>{t('মুদ্রা নিশ্চিত হয়নি এমন প্যাকেজ','Packages with unverified currency')} · {count.format(summary.unknownPackageCount)}</p>}
    </section>
    <section aria-label={t('অনুমোদিত মানি রসিদ','Approved Money Receipts')}>
      <h3>{t('অনুমোদিত মানি রসিদ','Approved Money Receipts')}</h3>
      {!receipts?<p role="status">{t('এই দেশের অনুমোদিত রসিদের হিসাব পাওয়া যায়নি।','Approved receipt totals are unavailable for this country.')}</p>:<>
        {completeReceipts&&receipts.approvedCount===0
          ?<p>{t('এই দেশে অনুমোদিত রসিদের সংখ্যা শূন্য।','Verified zero approved receipts for this country.')}{emptyReceipt&&<> · <strong>{money(emptyReceipt.amountMinor,emptyReceipt.currency)}</strong></>}</p>
          :<p>{t('এই দেশের সঙ্গে মেলা অনুমোদিত রসিদ','Approved receipts matched to this country')} · {count.format(receipts.approvedCount)}</p>}
        {receipts.buckets.filter(bucket=>bucket.count>0).map(bucket=><p key={bucket.currency}>{money(bucket.amountMinor,bucket.currency)} · {count.format(bucket.count)} {t('রসিদ','receipts')}</p>)}
        {receipts.unknownCurrencyCount>0&&<p className={css.warning}>{t('মুদ্রা নিশ্চিত হয়নি এমন অনুমোদিত রসিদ','Approved receipts with unverified currency')} · {count.format(receipts.unknownCurrencyCount)}</p>}
        {receipts.unknownAmountCount>0&&<p className={css.warning}>{t('পরিমাণ যাচাই বাকি এমন অনুমোদিত রসিদ','Approved receipts with an unverified amount')} · {count.format(receipts.unknownAmountCount)}</p>}
        {receipts.unresolvedCountryCount>0&&<p className={css.warning}>{t('এজেন্সির যেসব রসিদের দেশ যাচাই বাকি','Agency receipts with unresolved destination')} · {count.format(receipts.unresolvedCountryCount)}</p>}
        {receipts.unresolvedStatusCount>0&&<p className={css.warning}>{t('এই দেশের যেসব রসিদের অনুমোদন যাচাই বাকি','Receipts with unresolved approval status in this country')} · {count.format(receipts.unresolvedStatusCount)}</p>}
      </>}
    </section>
  </>;
}
