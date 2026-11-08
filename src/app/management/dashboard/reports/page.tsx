'use client';
import LeadPerformanceReport from '@/components/reports/LeadPerformanceReport';
import { FinanceReportCountryProvider } from '@/components/finance-center/CountryScopeControl';
import { useCountry } from '@/context/CountryContext';
function CountryReportsPage() {
  const { selectedCountry, setSelectedCountry } = useCountry();
  return <LeadPerformanceReport initialCountry={selectedCountry} onCountryChange={setSelectedCountry} allowNotify />;
}
export default function ReportsPage() {
  return <FinanceReportCountryProvider><CountryReportsPage /></FinanceReportCountryProvider>;
}
