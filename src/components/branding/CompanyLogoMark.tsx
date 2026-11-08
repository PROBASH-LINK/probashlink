import type {CompanyId} from '@/lib/companies/catalog';
import styles from './company-logo-mark.module.css';

const positions:Record<CompanyId,string>={alislah:'0%',thawabet:'25%',srp:'50%',mahmuda:'75%',ayman:'100%'};
/** Decorative logo beside an existing company name; one shared cached sprite. */
export default function CompanyLogoMark({company}:{company:CompanyId}){
 return <span aria-hidden="true" data-company-logo={company} className={styles.logo} style={{backgroundPosition:`${positions[company]} center`}}/>;
}
