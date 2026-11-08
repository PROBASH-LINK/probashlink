export const notificationRefreshEvent='probashlink-notifications-refresh';

/** A refresh hint only: native must authenticate and fetch its own counts. */
export function notificationsChanged(){
 if(typeof window==='undefined')return;
 window.dispatchEvent(new Event(notificationRefreshEvent));
 // Production removes info/log calls; warn is preserved like the chat-shell bridge.
 console.warn('PROBASHLINK_NOTIFICATIONS_CHANGED');
}
