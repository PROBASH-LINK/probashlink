export type InboxScrollPosition={scope:string;top:number;anchor:string|null;offset:number};

/** Remember a visible row, not only pixels: hidden content may be remeasured. */
export function captureInboxScroll(list:HTMLElement|null,scope:string):InboxScrollPosition|null{
  if(!list||list.clientHeight===0)return null;
  const top=list.scrollTop;
  if(top<=0)return {scope,top:0,anchor:null,offset:0};
  const viewport=list.getBoundingClientRect();
  const rows=list.querySelectorAll<HTMLElement>('[data-inbox-row]');
  // Rows are ordered vertically. Avoid measuring every offscreen row in a large inbox.
  let low=0,high=rows.length;
  while(low<high){const middle=(low+high)>>>1;if(rows[middle].getBoundingClientRect().bottom<=viewport.top)low=middle+1;else high=middle;}
  const row=rows[low];
  return {scope,top,anchor:row?.getAttribute('data-inbox-row')??null,offset:row?row.getBoundingClientRect().top-viewport.top:0};
}

export function restoreInboxScroll(list:HTMLElement|null,scope:string,saved:InboxScrollPosition|null):boolean{
  if(!list||list.clientHeight===0||!saved||saved.scope!==scope)return false;
  const anchor=saved.anchor?Array.from(list.querySelectorAll<HTMLElement>('[data-inbox-row]')).find(row=>row.getAttribute('data-inbox-row')===saved.anchor):null;
  const top=anchor?list.scrollTop+anchor.getBoundingClientRect().top-list.getBoundingClientRect().top-saved.offset:saved.top;
  // A removed/filtered row falls back to a bounded position; never recreate a row.
  list.scrollTop=Math.max(0,Math.min(top,list.scrollHeight-list.clientHeight));
  return true;
}
