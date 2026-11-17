export type FollowupReadScope={search:string;period:string;country:string;workspace:unknown};
/** Only typing is debounced; first load, period, page and country changes read immediately. */
export function followupReadDelay(previous:FollowupReadScope|null,next:FollowupReadScope){
 return previous&&previous.search!==next.search&&previous.period===next.period&&previous.country===next.country&&previous.workspace===next.workspace?350:0;
}
