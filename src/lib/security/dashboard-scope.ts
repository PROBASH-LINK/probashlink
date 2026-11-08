type Staff = { id: number; username: string; name: string; role: string };
const tables = new Set(['passport_list','money_receipts','interview_list','staff_list','leads','whatsapp_conversations','notices','activity_logs','lead_call_logs']);
export function scopeDashboardQuery(table: string, input: URLSearchParams, staff: Staff): URLSearchParams {
  if (!tables.has(table) || !['Admin','HR','Staff','Operations'].includes(staff.role)) throw Error('DASHBOARD_SCOPE_DENIED');
  if (staff.role === 'Operations' && !['passport_list','leads','whatsapp_conversations','lead_call_logs'].includes(table)) throw Error('DASHBOARD_SCOPE_DENIED');
  const query = new URLSearchParams(input);
  if (staff.role === 'Admin') return query;
  const own = [...new Set([staff.username, staff.name].filter(Boolean))];
  if (!staff.username) throw Error('DASHBOARD_SCOPE_DENIED');
  const values = `in.(${own.map(value => JSON.stringify(value)).join(',')})`;
  if (table === 'lead_call_logs') query.append('staff_username', `eq.${staff.username}`);
  else if (table === 'leads') query.append('assigned_to', values);
  else if (table === 'whatsapp_conversations') query.append('assigned_staff', `eq.${staff.username}`);
  else if (table === 'passport_list' && ['Staff','Operations'].includes(staff.role)) query.append('staff', values);
  else if (table === 'interview_list') query.append('staff_ref', values);
  else if (table === 'staff_list') query.append('id', `eq.${staff.id}`);
  else if (table === 'activity_logs') query.append('username', `eq.${staff.username}`);
  else if (table === 'notices' || (table === 'money_receipts' && staff.role === 'Staff')) query.append('id', 'is.null');
  return query;
}
