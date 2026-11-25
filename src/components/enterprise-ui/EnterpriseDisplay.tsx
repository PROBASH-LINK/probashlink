import type {ReactNode} from 'react';
import {readEnterpriseDisplay} from '@/lib/enterprise-ui/server';
import {EnterpriseDisplayProvider} from './EnterprisePreferences';

/** Server wrapper: seeds the enterprise display provider from the viewer's cookies. */
export default async function EnterpriseDisplay({children}: {children: ReactNode}) {
  const {theme, language} = await readEnterpriseDisplay();
  return <EnterpriseDisplayProvider theme={theme} language={language}>{children}</EnterpriseDisplayProvider>;
}
