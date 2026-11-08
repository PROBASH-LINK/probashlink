/** Legacy UI adapter: privileged authorization and Meta credentials stay on the server. */
export async function sendOfficialNotification(input: URLSearchParams | Record<string, unknown>, kind = 'workflow') {
  const fields = input instanceof URLSearchParams ? Object.fromEntries(input.entries()) : input;
  const response = await fetch('/api/legacy-notifications', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind, phone: fields.phone || fields.to, message: fields.message || fields.body || fields.caption || '',
      image: fields.image, document: fields.document, filename: fields.filename, eventKey: fields.eventKey }),
  });
  const result = await response.json();
  if (!response.ok || !result.queued) {
    const messages: Record<string,string> = {
      RICH_NOTIFICATIONS_DISABLED: 'WhatsApp notification এখনো চালু হয়নি। মূল তথ্য সংরক্ষিত থাকলে আবার জমা দেবেন না।',
      AI_OWNER_REQUIRED: 'এই notification পাঠাতে যাচাইকৃত Admin account প্রয়োজন।',
      NOTIFICATION_QUEUE_UNAVAILABLE: 'তথ্য সংরক্ষিত হয়েছে; notification queue-তে যোগ করা যায়নি।',
    };
    throw Error(messages[result.error] || 'WhatsApp notification queue-তে যোগ করা যায়নি।');
  }
  return result as { queued: true; state: string };
}
