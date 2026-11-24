// Run from the primary project in the operator's local terminal. This CLI
// never loads production configuration and has no provider or network calls.
import {realpathSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {customerPreviewDirectory} from './customer-order-directory.ts';
import {issueLocalManagerInvite} from './partner-session-store.mjs';

if (realpathSync(process.cwd()) !== realpathSync(fileURLToPath(new URL('../../../',import.meta.url))))
  throw new Error('Run this local preview command from its project root.');
process.stdout.write(issueLocalManagerInvite(customerPreviewDirectory())+'\n');
