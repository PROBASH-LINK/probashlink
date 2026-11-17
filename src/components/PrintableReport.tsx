import { forwardRef } from 'react';

interface PrintableReportProps {
    passports: {id: string | number; name?: string | null; passport_no?: string | null; takamol_status?: string | null; visa_submission_status?: string | null}[];
    filterStatus: string;
    selectedCountry: string;
}

const PrintableReport = forwardRef<HTMLDivElement, PrintableReportProps>(
    ({ passports, filterStatus, selectedCountry }, ref) => {
        return (
            <div className="absolute left-[-9999px] top-0 pointer-events-none">
                <div ref={ref} className="theme-paper w-[1100px] bg-surface-white p-12 font-sans" style={{ width: '1100px', backgroundColor: '#ffffff' }}>
                    <div className="text-center mb-8 border-b-4 border-blue-900 pb-6">
                        <h1 className="text-5xl font-black text-ink-blue-900 uppercase tracking-wider">AL ISLAH INT.</h1>
                        <p className="text-xl font-bold text-ink-gray-600 mt-2 tracking-widest uppercase">RL - 1628</p>
                        <h2 className="text-2xl font-bold text-ink-gray-800 mt-4 bg-surface-gray-100 inline-block px-6 py-2 rounded-xl border border-line-gray-200">
                            Visa Processing Status: <span className="text-ink-blue-700">{filterStatus}</span> ({selectedCountry})
                        </h2>
                    </div>

                    <table className="w-full border-collapse border-2 border-gray-400">
                        <thead>
                            <tr className="bg-surface-gray-200 text-ink-gray-900 text-sm uppercase tracking-wider">
                                <th className="border border-gray-400 p-4 text-center font-black">SL</th>
                                <th className="border border-gray-400 p-4 font-black">Candidate Name</th>
                                <th className="border border-gray-400 p-4 font-black">Passport No</th>
                                <th className="border border-gray-400 p-4 font-black">Takamol Trade</th>
                                <th className="border border-gray-400 p-4 font-black">Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            {passports.map((item, index) => (
                                <tr key={item.id} className={`text-base ${index % 2 === 0 ? 'bg-surface-white' : 'bg-surface-gray-50'}`}>
                                    <td className="border border-line-gray-300 p-4 text-center font-bold text-ink-gray-600">{index + 1}</td>
                                    <td className="border border-line-gray-300 p-4 font-black text-ink-gray-800 uppercase">{item.name}</td>
                                    <td className="border border-line-gray-300 p-4 font-mono font-bold text-ink-blue-700">{item.passport_no}</td>
                                    <td className="border border-line-gray-300 p-4 font-bold text-ink-gray-700">{item.takamol_status || "-"}</td>
                                    <td className={`border border-line-gray-300 p-4 font-black ${item.visa_submission_status === 'ISSUE VISA' ? 'text-ink-blue-700' : 'text-ink-gray-800'}`}>
                                        {item.visa_submission_status || "MOFA DONE"}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>

                    <div className="mt-10 flex justify-between items-center text-ink-gray-500 font-bold border-t-2 border-line-gray-200 pt-6">
                        <p className="text-lg">Total Records: <span className="text-ink-black font-black">{passports.length}</span></p>
                        <div className="text-right">
                            <p>Date: {new Date().toLocaleDateString('en-GB')}</p>
                            <p className="text-xs font-semibold mt-1 uppercase tracking-widest text-ink-gray-600">System Generated Report</p>
                        </div>
                    </div>
                </div>
            </div>
        );
    }
);

PrintableReport.displayName = 'PrintableReport';
export default PrintableReport;
