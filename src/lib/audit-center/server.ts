import 'server-only';
import {currentAccess,selectAuthority} from '@/lib/access-control/server';
import {AccessError} from '@/lib/security/access';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import {canReadAudit,canExportAudit} from './access';
import type {AuditFilters} from './filters';
import {unavailable} from './presentation';

export async function auditContext(f:AuditFilters){
  const {client,choices}=await currentAccess();
  const viewer=selectAuthority(choices,f.role,f.role==='master_admin'?null:f.agency);
  if(!canReadAudit(viewer))throw new AccessError(403,'ACCESS_DENIED');
  const exportAllowed=canExportAudit(viewer)&&!previewRuntime(process.env)&&process.env.VERCEL_ENV!=='preview'&&process.env.PROBASHLINK_LOCAL_READ_ONLY!=='true';
  return {client,viewer,exportAllowed};
}
export function rpcFailure(error:{code?:string;message?:string}|null){
  if(!error)return;
  if(error.code==='28000')throw new AccessError(401,'SIGN_IN_REQUIRED');
  if(error.code==='42501')throw new AccessError(403,'ACCESS_DENIED');
  if(error.code==='22023')throw new AccessError(400,'INVALID_AUDIT_FILTER');
  if(error.code==='54000')throw new AccessError(413,'EXPORT_LIMIT_EXCEEDED');
  if(error.code==='40001'||error.code==='23505')throw new AccessError(409,'EXPORT_CONFLICT');
  unavailable();
}
