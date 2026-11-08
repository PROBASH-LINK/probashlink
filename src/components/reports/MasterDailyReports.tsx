'use client';

import LeadPerformanceReport from './LeadPerformanceReport';
import OperationsDailySummary from './OperationsDailySummary';
import type { LeadReportFilters } from '@/lib/reports/lead-performance';
import { FinanceReportCountryProvider } from '@/components/finance-center/CountryScopeControl';
import { useCountry } from '@/context/CountryContext';

const renderOverview = (filters: LeadReportFilters, refreshRevision: number) => <OperationsDailySummary filters={filters} refreshRevision={refreshRevision} />;

function CountryDailyReport() {
  const { selectedCountry, setSelectedCountry } = useCountry();
  return <LeadPerformanceReport presentation="daily" initialCountry={selectedCountry} onCountryChange={setSelectedCountry} allowNotify renderOverview={renderOverview} />;
}

export default function MasterDailyReports() {
  return <FinanceReportCountryProvider><CountryDailyReport /></FinanceReportCountryProvider>;
}
