import {serveWorkspaceWithCentralReport} from '../_shared/central-report-route.ts';
import {workspaceRequest} from './workspace.ts';

serveWorkspaceWithCentralReport('company-workspace', workspaceRequest);
