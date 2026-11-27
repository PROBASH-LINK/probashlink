// OS-local fixture only. No hosted credentials or production service calls.
import {realpathSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {customerPreviewDirectory} from './customer-order-directory.ts';
import {issueFinanceCode,revokeFinanceGrant} from './finance-session-store.mjs';

if(realpathSync(process.cwd())!==realpathSync(fileURLToPath(new URL('../../../',import.meta.url))))
  throw new Error('Run from the primary local project root.');
const args=process.argv.slice(2);
if(args.length===2 && args[0]==='--revoke'){
  if(!revokeFinanceGrant(customerPreviewDirectory(),args[1]))throw new Error('No active local grant for this subject.');
  process.stdout.write('Revoked the local fixture role.\n');
}else if(args.length===1){
  process.stdout.write(issueFinanceCode(customerPreviewDirectory(),args[0])+'\n');
}else{throw new Error('Choose maker, checker, poster, manager or master.');}
