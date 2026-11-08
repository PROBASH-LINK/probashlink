export function deliveryFailure(errorCode?: string | null) {
  const match = errorCode?.match(/^(?:META_ERROR_)?(\d{1,10})(?:_SUBCODE_(\d{1,10}))?(?:_REASON_(WINDOW|AUTH|PERMISSION|RECIPIENT))?$/);
  const code = match?.[1];
  const reason = match?.[3];
  const label = code === '131031' ? 'Meta account locked'
    : reason === 'WINDOW' ? 'Reply window closed'
    : reason === 'AUTH' ? 'Channel authorization needed'
    : reason === 'PERMISSION' ? 'Channel permission required'
    : reason === 'RECIPIENT' ? 'Recipient unavailable'
    : code ? 'Meta rejected message' : 'Not sent';
  const detail = reason === 'WINDOW' ? 'Wait for a new customer message before replying.'
    : reason === 'AUTH' || reason === 'PERMISSION' ? 'Ask your administrator to check this channel’s Meta connection.'
    : reason === 'RECIPIENT' ? 'Meta could not send to this recipient.'
    : code ? 'Meta rejected this request. Ask your administrator to check the provider error.' : 'Message not sent.';
  return { code, label, title: `${detail}${code ? ` Code ${code}${match?.[2] ? `, subcode ${match[2]}` : ''}.` : ''}` };
}
