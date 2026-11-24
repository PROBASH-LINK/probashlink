import { notFound } from 'next/navigation';
import FinancePortal from '../FinancePortal';
import { isFinanceScope } from '../finance-ui';

export default async function Page({params}:{params:Promise<{scope:string}>}) {
  const {scope}=await params;
  if (!isFinanceScope(scope)) notFound();
  return <FinancePortal key={scope} scope={scope}/>;
}
