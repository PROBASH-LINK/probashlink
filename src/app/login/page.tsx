import type {Metadata} from 'next';
import CompanyLoginPage,{loginMetadata,type LoginPageProps} from '@/components/auth/CompanyLoginPage';
const workspaceMetadata: Metadata = {
 title: {absolute: 'Sign in · PROBASHLINK'},
 description: 'Sign in to your secure business workspace.',
 robots: {index: false, follow: false},
 icons: {icon: '/workspace-icon.svg', apple: '/workspace-icon.svg'},
 openGraph: {title: 'PROBASHLINK', description: 'Secure team sign-in.', siteName: 'PROBASHLINK', images: []},
 twitter: {title: 'PROBASHLINK', description: 'Secure team sign-in.', images: []},
};
export function generateMetadata(props:LoginPageProps){return loginMetadata(props,workspaceMetadata);}
export default CompanyLoginPage;
