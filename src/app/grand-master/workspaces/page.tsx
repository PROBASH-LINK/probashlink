import {renderWorkspaceDirectory} from '@/components/master-dashboard/OrganizationWorkspaceDirectory';
export const dynamic='force-dynamic';
export const metadata={title:'Organization workspaces · Grand Master',robots:{index:false,follow:false}};

export default function Page({searchParams}:PageProps<'/grand-master/workspaces'>) {
  return renderWorkspaceDirectory('founder',searchParams);
}
