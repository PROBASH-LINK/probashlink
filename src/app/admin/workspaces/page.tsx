import {renderWorkspaceDirectory} from '@/components/master-dashboard/OrganizationWorkspaceDirectory';
export const dynamic='force-dynamic';
export const metadata={title:'Organization workspaces · Master Admin',robots:{index:false,follow:false}};

export default function Page({searchParams}:PageProps<'/admin/workspaces'>) {
  return renderWorkspaceDirectory('master',searchParams);
}
