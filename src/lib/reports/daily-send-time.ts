/** Exact scheduled cutoffs. All other report readers keep their own date rules. */
export function isReportSendTime(company:string, instant:number):boolean {
  if(!['alislah','thawabet','srp','mahmuda','ayman'].includes(company)||!Number.isSafeInteger(instant))return false;
  const local=new Date(instant + 6*3_600_000);
  return (local.getUTCHours()===12 || local.getUTCHours()===17) &&
    local.getUTCMinutes()===30 && local.getUTCSeconds()===0 && local.getUTCMilliseconds()===0;
}
