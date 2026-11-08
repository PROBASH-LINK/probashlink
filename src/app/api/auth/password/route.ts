import {previewRuntime} from '@/lib/security/preview-write-policy';
import {isIsolatedCompanyId} from '@/lib/companies/catalog';
import {requireCompanyAccess} from '@/lib/companies/access';
import { requirePermission, AccessError, accessFailure } from '@/lib/security/access';
import { readJson, privateHeaders } from '@/lib/security/http';
import { authConfiguration } from '@/lib/security/auth-config';
import { PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH } from '@/lib/security/password-setup';

export async function POST(request: Request) {
  try {
    const company=new URL(request.url).searchParams.get('company');
    if(company!==null&&!isIsolatedCompanyId(company))throw new AccessError(400,'INVALID_COMPANY');
    const {supabase}=isIsolatedCompanyId(company)?await requireCompanyAccess(company,request):await requirePermission('portal.management',request);
    if(previewRuntime(process.env)||(await authConfiguration()).preview)throw new AccessError(403,'PREVIEW_READ_ONLY');
    const body = await readJson(request);
    if(Object.keys(body).some(key=>!['current_password','password'].includes(key)))throw new AccessError(400,'INVALID_PASSWORD_INPUT');
    const current = body.current_password;
    const password = body.password;
    if (typeof current !== 'string' || current.length < 1 || current.length > 128 ||
        typeof password !== 'string' || password.length < PASSWORD_MIN_LENGTH || password.length > PASSWORD_MAX_LENGTH || current === password) {
      throw new AccessError(400, 'INVALID_PASSWORD_INPUT');
    }
    // Auth verifies the existing password and hashes the replacement. Never use staff_list.password.
    const { error } = await supabase.auth.updateUser({ password, current_password: current });
    if (error) throw new AccessError(400, 'PASSWORD_CHANGE_REJECTED');
    return Response.json({ success: true }, { headers: privateHeaders });
  } catch (error) { return accessFailure(error); }
}
