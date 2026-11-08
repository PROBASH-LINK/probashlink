export function LeadCountBadge({count,showZero=false,as:Tag='span'}:{count:number|null;showZero?:boolean;as?:'span'|'b'}){
 return count!==null&&(count>0||showZero)?<Tag aria-label={`${count} new leads`}>{count>99?'99+':count}</Tag>:null;
}
