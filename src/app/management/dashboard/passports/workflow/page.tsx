import {redirect} from 'next/navigation';

/** Existing bookmarks resolve to the independently guarded Master workspace. */
export default function PassportWorkflowPage(){redirect('/admin/companies/alislah/workflow');}
