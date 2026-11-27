// OS-local fixture authority. The application never creates a hosted grant.
import {realpathSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {customerPreviewDirectory} from './customer-order-directory.ts';
import {issueFinanceCode} from './finance-session-store.mjs';

if(realpathSync(process.cwd())!==realpathSync(fileURLToPath(new URL('../../../',import.meta.url)))){
  throw new Error('Run from the local project root.');
}
const role=process.argv[2];
if(process.argv.length!==3||!['manager','master','backup'].includes(role))throw new Error('Choose manager, master or backup.');
process.stdout.write(issueFinanceCode(customerPreviewDirectory(),'operations_'+role,Date.now(),'operations')+'\n');
