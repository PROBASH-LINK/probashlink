import 'server-only';
import {requireCompanyAccess} from './access';
import {companyBusinessData} from './business-data';
import {companyServices} from './catalog';
import {passportDocumentLink} from './passport-document';
import {companyDocumentUrl} from './document-ticket';
import {requireCompanyWorkspaces} from './server-config';
import {AccessError,accessFailure} from '@/lib/security/access';
import {previewRuntime,previewBlockedResponse} from '@/lib/security/preview-write-policy';
import {privateHeaders} from '@/lib/security/http';
import {isUuid} from '@/lib/security/policy';

export async function companyOperationsRoute(company:'srp'|'mahmuda'|'ayman',request: Request) {
  const write = request.method === 'POST';
  if (write && previewRuntime(process.env)) return previewBlockedResponse();
  try {
    requireCompanyWorkspaces();
    const actor = await requireCompanyAccess(company,request);
    if (write && process.env.COMPANY_WORKSPACE_WRITES_ENABLED !== 'true') throw new AccessError(403,'WRITES_NOT_ENABLED');
    const {origin,publicKey,accessToken} = await companyBusinessData(actor,request);
    const target = new URL('/functions/v1/' + companyServices[company].functionPrefix + '-workspace', origin);
    target.searchParams.set('view','operations');
    const headers = new Headers({Authorization:'Bearer ' + accessToken, apikey:publicKey});
    let body: BodyInit | undefined;
    let action: unknown;
    if (write) {
      const key = request.headers.get('Idempotency-Key');
      if (!isUuid(key)) throw new AccessError(400,'INVALID_INPUT');
      headers.set('Idempotency-Key',key);
      const type = request.headers.get('content-type')?.split(';')[0];
      if (type === 'multipart/form-data') {
        if (Number(request.headers.get('content-length')) > 5300000) throw new AccessError(413,'INVALID_DOCUMENT');
        const form = await request.formData();
        const file = form.get('file');
        if (!(file instanceof File) || !file.size || file.size > 5242880) throw new AccessError(413,'INVALID_DOCUMENT');
        body = form;
      } else {
        if (type !== 'application/json') throw new AccessError(400,'INVALID_INPUT');
        body = await request.text();
        if (body.length > 16000) throw new AccessError(400,'INVALID_INPUT');
        try { action = JSON.parse(body)?.action; } catch { throw new AccessError(400,'INVALID_INPUT'); }
        if (typeof action !== 'string') throw new AccessError(400,'INVALID_INPUT');
        headers.set('Content-Type','application/json');
      }
    } else {
      const query = new URL(request.url).searchParams;
      for (const name of ['view','id','search','page']) {
        const value = query.get(name);
        if (value !== null) target.searchParams.set(name === 'view' ? 'resource' : name,value);
      }
    }
    const response = await fetch(target,{method:request.method,headers,body,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(70000)});
    const value = await response.json();
    if (!response.ok) {
      const code = typeof value?.error === 'string' && /^[A-Z][A-Z0-9_]{1,99}$/.test(value.error) ? value.error : 'COMPANY_OPERATIONS_UNAVAILABLE';
      throw new AccessError(response.status,code);
    }
    if (value?.company !== company) throw new AccessError(503,'COMPANY_RESPONSE_NOT_VERIFIED');
    if (!write && new URL(request.url).searchParams.get('view') === 'passport') {
      const id=Number(new URL(request.url).searchParams.get('id'));
      if(!Number.isSafeInteger(id)||id<1||value.passport?.id!==id||!Array.isArray(value.passport.documents))throw new AccessError(503,'COMPANY_RESPONSE_NOT_VERIFIED');
      const passport=value.passport;
      if(passport.passport_scan)passport.passport_scan=passportDocumentLink(company,id);
      for(const document of passport.documents){
        if(!isUuid(document?.id))throw new AccessError(503,'DOCUMENT_BINDING_INVALID');
        document.url=passportDocumentLink(company,id,document.id);
      }
    }
    if (action === 'document-ticket') companyDocumentUrl(company,value.uploadUrl,value.path,true);
    return Response.json(value,{status:response.status,headers:privateHeaders});
  } catch (error) { return accessFailure(error); }
}
