"use client";
import {useStaffPageLanguage} from '@/components/staff-dashboard/StaffRuntime';
import staffStyles from '@/components/staff-dashboard/staff.module.css';
import PassportScanPreview from './PassportScanPreview';
import PassportFormModal from '@/components/PassportFormModal';
import PassportTable from '@/app/management/dashboard/passports/PassportTable';
import {Toaster} from 'react-hot-toast';
import {useState,type Dispatch,type SetStateAction} from 'react';
import {passportRecord,type PassportRecord,type PassportUser,type PassportWorkspace,type StaffIdentity} from './passport-types';
import PassportReaderSavedDetails from '@/components/passport-reader/PassportReaderSavedDetails';
type Props={company:PassportWorkspace['company'];statusFilter:string;setStatusFilter:(value:string)=>void;setPage:Dispatch<SetStateAction<number>>;currentUser:PassportUser|null;selectedStaff:string;setSelectedStaff:(value:string)=>void;staffList:StaffIdentity[];searchTerm:string;setSearchTerm:(value:string)=>void;setEditData:(value:null)=>void;setIsModalOpen:(value:boolean)=>void;stats?:{total:number;currentMonth:number;previousMonth:number};passports:Record<string,unknown>[];totalCount?:number;page:number;isNewEntry?:unknown;handleViewScan:(id:number)=>void;handleOpenEdit?:(value:PassportRecord)=>void;isModalOpen:boolean;fetchData:()=>unknown;fetchStats:()=>unknown;editData?:Record<string,unknown>|null;categoriesList?:Record<string,unknown>[];allPassportsForRef?:unknown[];selectedCountry:string;isViewModalOpen:boolean;setIsViewModalOpen:(value:boolean)=>void;loadingScan:boolean;selectedScan:string|null;readOnly?:boolean;registrationAvailable?:boolean;scanAvailable?:boolean;loading?:boolean;error?:string;onRetry?:()=>void;workspace?:PassportWorkspace};
export default function PassportListView({company,statusFilter,setStatusFilter,setPage,currentUser,selectedStaff,setSelectedStaff,staffList,searchTerm,setSearchTerm,setEditData,setIsModalOpen,stats={total:0,currentMonth:0,previousMonth:0},passports:rawPassports,totalCount=0,page,isNewEntry,handleViewScan,handleOpenEdit,isModalOpen,fetchData,fetchStats,editData,categoriesList,allPassportsForRef,selectedCountry,isViewModalOpen,setIsViewModalOpen,loadingScan,selectedScan,readOnly:requestedReadOnly=false,registrationAvailable=true,scanAvailable=true,loading=false,error,onRetry,workspace}: Props) {
const language=useStaffPageLanguage('en');
const t=(bn:string,en:string)=>language==='bn'?bn:en;
const staff=currentUser?.role==='Staff';
const passports=rawPassports.map(passportRecord);
const ITEMS_PER_PAGE=10;
const readOnly=requestedReadOnly||(company!=='alislah'&&!workspace);
const [detailRecord,setDetailRecord]=useState<{company:string;id:number;name:string}|null>(null);
  if(workspace&&workspace.company!==company)throw Error('Passport workspace agency mismatch.');
  return (
    <div className={`w-full flex flex-col relative font-sans text-ink-slate-900 ${staff?'':'min-h-screen bg-surface-slate-50 pb-20'}`}>
      <Toaster position="top-center" />

      {/* Header Bar */}
      <div className={`bg-surface-white shadow-xs border-b border-line-slate-300 sticky top-0 z-10 px-4 py-4 mb-4 ${staff?staffStyles.moduleCard:''}`}>
        <div className="flex flex-col xl:flex-row justify-between items-center gap-4 max-w-7xl mx-auto min-w-0">
            <div className="w-full md:w-auto text-left">
                <h1 className="text-2xl font-black text-ink-slate-950">
                    {t('পাসপোর্ট তালিকা','Passport list')}
                </h1>
            </div>

            <div className="flex flex-col sm:flex-row flex-wrap w-full xl:w-auto gap-2.5 min-w-0">
                <select
                    value={statusFilter}
                    onChange={(e) => { setStatusFilter(e.target.value); setPage(0); }}
                    className="w-full md:w-36 border-2 border-line-slate-300 bg-surface-white px-3 py-2.5 rounded-xl text-xs font-black text-ink-slate-900 outline-none focus:border-blue-600 shadow-xs cursor-pointer"
                >
                    <option value="All">{t('সব স্ট্যাটাস','All Status')}</option>
                    <option value="Active">{t('সক্রিয়','Active')}</option>
                    <option value="Processing">{t('প্রক্রিয়াধীন','Processing')}</option>
                    <option value="Issued">{t('ইস্যু হয়েছে','Issued')}</option>
                    <option value="Delivered">{t('হস্তান্তর হয়েছে','Delivered')}</option>
                </select>

                {(currentUser?.role === "Admin" || currentUser?.role === "HR" || currentUser?.role === "Operations") && (
                    <select
                        value={selectedStaff}
                        onChange={(e) => { setSelectedStaff(e.target.value); setPage(0); }}
                        className="w-full md:w-48 border-2 border-line-slate-300 bg-surface-white px-3 py-2.5 rounded-xl text-xs font-black text-ink-slate-900 outline-none focus:border-blue-600 shadow-xs cursor-pointer"
                    >
                        <option value="">All Staffs</option>
                        {staffList.map((s) => <option key={s.name} value={s.name}>{s.name}</option>)}
                    </select>
                )}

                <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => {setSearchTerm(e.target.value); setPage(0);}}
                    placeholder={t('আইডি, নাম বা পাসপোর্ট খুঁজুন…','Search ID, Name, Passport...')}
                    className="w-full md:w-60 border-2 border-line-slate-300 bg-surface-white px-4 py-2.5 rounded-xl text-xs font-black outline-none focus:border-blue-600 text-ink-slate-950 shadow-xs placeholder:text-ink-slate-600"
                />

                {registrationAvailable && (currentUser?.role === "Admin" || currentUser?.role === "HR" || currentUser?.role === "Operations" || currentUser?.role === "Staff" && company === 'alislah') && (
                    <button
                        disabled={readOnly}
                        onClick={() => { setEditData(null); setIsModalOpen(true); }}
                        className="w-full md:w-auto bg-action-blue-600 hover:bg-blue-700 text-white px-6 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider shadow-md transition active:scale-95 cursor-pointer"
                    >
                        {t('+ নতুন নিবন্ধন','+ New Registration')}
                    </button>
                )}
            </div>
        </div>
      </div>

      {error?<div role="alert" className="px-6 py-8"><p>{error}</p><button onClick={onRetry}>{t('আবার চেষ্টা করুন','Try again')}</button></div>:loading?<div role="status" className="p-8">{t('পাসপোর্ট লোড হচ্ছে…','Loading passports…')}</div>:<div className="px-4 max-w-7xl mx-auto w-full space-y-4">
        <div className="grid grid-cols-3 gap-3 md:gap-6" data-staff-passport-metrics={staff||undefined}>
            <div className="bg-surface-white p-4 md:p-5 rounded-2xl shadow-xs border-2 border-line-blue-200 relative overflow-hidden transition hover:shadow-md">
                <p className="text-xs font-black text-ink-slate-500 uppercase tracking-widest">{t('মোট','Total')}</p>
                <h3 className="text-2xl md:text-4xl font-black text-ink-blue-700 mt-1">{stats.total}</h3>
            </div>
            <div className="bg-surface-white p-4 md:p-5 rounded-2xl shadow-xs border-2 border-line-emerald-200 relative overflow-hidden transition hover:shadow-md">
                <p className="text-xs font-black text-ink-slate-500 uppercase tracking-widest">{t('এই মাস','This Month')}</p>
                <h3 className="text-2xl md:text-4xl font-black text-ink-emerald-700 mt-1">{stats.currentMonth}</h3>
            </div>
            <div className="bg-surface-white p-4 md:p-5 rounded-2xl shadow-xs border-2 border-line-purple-200 relative overflow-hidden transition hover:shadow-md">
                <p className="text-xs font-black text-ink-slate-500 uppercase tracking-widest">{t('গত মাস','Last Month')}</p>
                <h3 className="text-2xl md:text-4xl font-black text-ink-purple-700 mt-1">{stats.previousMonth}</h3>
            </div>
        </div>

        <PassportTable
            language={language}
            passports={passports}
            totalCount={totalCount}
            page={page}
            setPage={setPage}
            ITEMS_PER_PAGE={ITEMS_PER_PAGE}
            currentUser={currentUser??undefined}
            isNewEntry={isNewEntry}
            handleViewScan={scanAvailable?handleViewScan:undefined}
            handleViewDetails={company==='alislah'?item=>setDetailRecord({company,id:item.id,name:item.name}):undefined}
            handleOpenEdit={readOnly?undefined:handleOpenEdit}
        />
      </div>}

      {detailRecord && detailRecord.company===company && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/80 p-4" onClick={()=>setDetailRecord(null)}>
        <section role="dialog" aria-modal="true" aria-labelledby="passport-record-details-title" className="w-full max-w-3xl max-h-[85vh] overflow-y-auto rounded-2xl bg-surface-white p-5" onClick={event=>event.stopPropagation()}>
          <div className="flex justify-between items-center gap-3 mb-4"><h2 id="passport-record-details-title" className="font-bold">Registration details — {detailRecord.name}</h2><button type="button" aria-label="Close registration details" onClick={()=>setDetailRecord(null)}>✕</button></div>
          <PassportReaderSavedDetails key={`${company}:${detailRecord.id}:${currentUser?.id||currentUser?.name}`} company={company} passportId={detailRecord.id} role={currentUser?.role}/>
        </section>
      </div>}
      {!readOnly&&(editData?!!handleOpenEdit:registrationAvailable)&&<PassportFormModal
        key={JSON.stringify([company,currentUser?.id,editData?.id,isModalOpen,workspace?.operationsScanReady])}
        workspace={workspace}
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={() => { setIsModalOpen(false); fetchData(); fetchStats(); }}
        editData={editData}
        currentUser={currentUser}
        categoriesList={categoriesList}
        staffList={staffList}
        allPassportsForRef={allPassportsForRef}
        selectedCountry={selectedCountry}
      />}

      {isViewModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/90 backdrop-blur-xs" onClick={() => setIsViewModalOpen(false)}>
            <div className="relative w-full max-w-4xl flex flex-col items-center">
                <button className="absolute -top-12 right-0 text-white text-3xl hover:text-ink-red-400 transition-colors font-bold cursor-pointer">✕</button>
                {loadingScan ? (
                    <div className="text-white flex flex-col items-center font-black uppercase tracking-widest text-xs animate-pulse gap-3">
                        <div className="w-8 h-8 border-4 border-white border-t-transparent rounded-full animate-spin"></div>
                        Fetching Document...
                    </div>
                ) : (
                    <PassportScanPreview source={selectedScan} />
                )}
            </div>
        </div>
      )}
    </div>
  );
}
