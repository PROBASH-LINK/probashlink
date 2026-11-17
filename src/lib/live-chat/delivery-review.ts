/** Age flags a missing result for review; it never invents delivery or authorizes a resend. */
export function deliveryNeedsReview(status:string,createdAt?:string|null,now=Date.now()){
 if(['needs_review','uncertain','unknown','review'].includes(status))return true;
 const created=createdAt?Date.parse(createdAt):NaN;
 return ['pending','sending'].includes(status)&&Number.isFinite(created)&&Number.isFinite(now)&&now-created>=5*60_000;
}
