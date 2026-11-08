import { AccessError, accessFailure, requirePermission } from '@/lib/security/access';
import { privateHeaders } from '@/lib/security/http';
import { validProfileImage } from '@/lib/security/profile';

// Directory rows stay small. Original pictures are fetched only when an avatar
// becomes visible, with the same caller-scoped RLS as the former browser query.
export async function GET(request: Request) {
  try {
    const id = new URL(request.url).searchParams.get('id');
    if (id !== null && !/^[1-9]\d{0,17}$/.test(id)) throw new AccessError(400, 'INVALID_STAFF');
    const { supabase } = await requirePermission('portal.management', request);
    if (id === null) {
      const { data, error } = await supabase.from('staff_list').select('id,name,phone').order('name').limit(500);
      if (error) throw new AccessError(503, 'STAFF_UNAVAILABLE');
      return Response.json({ rows: (data || []).map(row => ({ ...row, image: `/api/live-chat/staff?id=${row.id}` })) }, { headers: privateHeaders });
    }
    const { data, error } = await supabase.from('staff_list').select('image').eq('id', id).maybeSingle();
    if (error) throw new AccessError(503, 'STAFF_UNAVAILABLE');
    if (!data) throw new AccessError(404, 'STAFF_UNAVAILABLE');
    const value = data.image;
    if (typeof value === 'string' && validProfileImage(value, 1024 * 1024)) {
      const separator = value.indexOf(',');
      return new Response(Buffer.from(value.slice(separator + 1), 'base64'), {
        headers: { ...privateHeaders, 'Content-Type': value.slice(5, value.indexOf(';')), 'Content-Disposition': 'inline' },
      });
    }
    // Keep existing hosted photos intact; never download arbitrary URLs on the server.
    if (typeof value === 'string') {
      try {
        const url = new URL(value, new URL(request.url).origin);
        if (!url.username && !url.password && ((value.startsWith('https://') && url.protocol === 'https:') || (value.startsWith('/') && !value.startsWith('//')))) {
          return new Response(null, { status: 302, headers: { ...privateHeaders, Location: url.href } });
        }
      } catch { /* Invalid/empty legacy picture uses the existing company logo. */ }
    }
    return new Response(null, { status: 302, headers: { ...privateHeaders, Location: '/images/logo.png' } });
  } catch (error) { return accessFailure(error); }
}
