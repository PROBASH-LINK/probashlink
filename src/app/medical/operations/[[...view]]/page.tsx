import OperationsPage from '@/components/medical-operations/OperationsPage';
export const dynamic='force-dynamic';
export const metadata={title:'মেডিকেল ব্যবস্থাপনা · PROBASH LINK',robots:{index:false,follow:false}};
export default function Page({params}:{params:Promise<{view?:string[]}>}){
  return <OperationsPage mode="manager" params={params}/>;
}
