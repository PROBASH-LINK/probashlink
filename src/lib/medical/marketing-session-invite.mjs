// Purpose-bound local invitation. No provider connection or production role assignment.
import {realpathSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {customerPreviewDirectory} from './customer-order-directory.ts';
import {issueFinanceCode} from './finance-session-store.mjs';

if (realpathSync(process.cwd())!==realpathSync(fileURLToPath(new URL('../../../',import.meta.url)))) {
  throw new Error('Run from the local project root.');
}
const roles = new Map([['marketing','marketing_writer'],['manager','marketing_manager'],['master','marketing_master']]);
const role = roles.get(process.argv[2]);
if (process.argv.length!==3 || !role) throw new Error('Choose marketing, manager or master.');
process.stdout.write(issueFinanceCode(customerPreviewDirectory(),role,Date.now(),'marketing')+'\n');
