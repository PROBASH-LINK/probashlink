// Run from the primary project in the operator's local terminal. This CLI
// never loads production configuration and has no provider or network calls.
import {realpathSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {customerPreviewDirectory} from './customer-order-directory.ts';
import {issueLocalManagerInvite, issueLocalDocumentReviewerInvite} from './partner-session-store.mjs';

if (realpathSync(process.cwd()) !== realpathSync(fileURLToPath(new URL('../../../',import.meta.url))))
  throw new Error('Run this local preview command from its project root.');
const args=process.argv.slice(2);
if (args.length>1 || (args.length===1 && args[0]!=='--document-review')) throw new Error('Unsupported local invitation.');
const issue=args.length===1 ? issueLocalDocumentReviewerInvite : issueLocalManagerInvite;
process.stdout.write(issue(customerPreviewDirectory())+'\n');
