"use client";
import {passportRecord, workCategory, type PassportRecord, type WorkCategory, type StaffIdentity, type PassportReference, type PassportUser} from '@/components/passports/passport-types';
import OperationsRoleWorkspace from '@/components/operations/OperationsRoleWorkspace';

import { Suspense, useState, useEffect, useCallback, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import PassportListView from "@/components/passports/PassportListView";
import AssignedPassportTracking from "@/components/passports/AssignedPassportTracking";
import { passportStaffIdentities } from "@/lib/security/management-access";
import { loadVerifiedProfile } from "@/lib/security/browser-session";
import {ReadFailure} from '@/lib/dashboard/read-json';

const ITEMS_PER_PAGE = 10;

export default function PassportListPage() {
  return <OperationsRoleWorkspace>
    <Suspense fallback={<p role="status" className="p-6 text-sm">কাজ লোড হচ্ছে…</p>}>
      <PassportWorkspaceView/>
    </Suspense>
  </OperationsRoleWorkspace>;
}

function PassportWorkspaceView() {
  const search = useSearchParams();
  return search.get('view') === 'workflow' ? <AssignedPassportTracking/> : <LegacyPassportListPage/>;
}
function LegacyPassportListPage() {
  const router = useRouter();
  const selectedCountry = "Saudi Arabia";

  const [passports, setPassports] = useState<PassportRecord[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [selectedStaff, setSelectedStaff] = useState("");
  const [currentUser, setCurrentUser] = useState<PassportUser | null>(null);
  const [categoriesList, setCategoriesList] = useState<WorkCategory[]>([]);
  const [staffList, setStaffList] = useState<StaffIdentity[]>([]);
  const [allPassportsForRef, setAllPassportsForRef] = useState<PassportReference[]>([]);

  const [page, setPage] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [readError,setReadError]=useState(""),[revision,setRevision]=useState(0);
  const [statsReady,setStatsReady]=useState(false),[tableReady,setTableReady]=useState(false);
  const dataRequest=useRef<AbortController|null>(null);

  const [stats, setStats] = useState({
      total: 0, currentMonth: 0, previousMonth: 0,
      activeCount: 0, processingCount: 0, issuedCount: 0, lockedCount: 0
  });

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editData, setEditData] = useState<PassportRecord | null>(null);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [selectedScan, setSelectedScan] = useState<string | null>(null);
  const [loadingScan, setLoadingScan] = useState(false);

  const isNewEntry = (uniqueId: string) => {
      if (!uniqueId) return false;
      return parseInt(uniqueId) >= 1201;
  };

  const fetchStats = useCallback(async (user: PassportUser, signal?:AbortSignal) => {
    let query = supabase
        .from('passport_list')
        .select('date, status, takamol_status')
        .eq('country', selectedCountry)
        .or('age.neq.9999,age.is.null');

    if (user.role !== "Admin" && user.role !== "HR") {
        const identities = passportStaffIdentities(user);
        if (!identities.length) {setStatsReady(true);return setStats({ total: 0, currentMonth: 0, previousMonth: 0, activeCount: 0, processingCount: 0, issuedCount: 0, lockedCount: 0 });}
        query = query.in('staff', identities);
    }

    if(signal)query=query.abortSignal(signal);
    const { data,error } = await query;
    if(signal?.aborted)return;
    if(error||!data){setReadError("Could not load passport totals. Please try again.");return;}
    if (data) {
        const now = new Date();
        const currentMonth = now.getMonth();
        const currentYear = now.getFullYear();
        let prevMonth = currentMonth - 1, prevYear = currentYear;
        if (prevMonth < 0) { prevMonth = 11; prevYear--; }

        let currMonthCount = 0, prevMonthCount = 0;
        let active = 0, processing = 0, issued = 0, locked = 0;

        data.forEach((item) => {
            if (item.date) {
                const d = new Date(item.date);
                if (d.getMonth() === currentMonth && d.getFullYear() === currentYear) currMonthCount++;
                if (d.getMonth() === prevMonth && d.getFullYear() === prevYear) prevMonthCount++;
            }
            if (item.status === 'Active' || item.status === 'Pending') {
                active++;
                if (item.takamol_status !== 'PASSED') locked++;
            }
            else if (item.status === 'Visa Requested') processing++;
            else if (item.status === 'Visa Issued' || item.status === 'Delivered') issued++;
        });

        setStatsReady(true);
        setStats({
            total: data.length, currentMonth: currMonthCount, previousMonth: prevMonthCount,
            activeCount: active, processingCount: processing, issuedCount: issued, lockedCount: locked
        });
    }
  }, [selectedCountry]);

  useEffect(() => {
    const controller=new AbortController();
    const loadMetadata = async () => {
        let user;
        try { user = await loadVerifiedProfile('management',{workspace:true,signal:controller.signal}); }
        catch(error) {
          if(controller.signal.aborted)return;
          if(error instanceof ReadFailure&&[401,403].includes(error.status))router.replace('/login');
          else setReadError('Could not check your connection. Please try again.');
          return;
        }
        if(controller.signal.aborted)return;
        setCurrentUser(user);
        void fetchStats(user,controller.signal);

        const ownIdentities = passportStaffIdentities(user);
        const ownPassportQuery = supabase.from('passport_list').select('id, unique_id, name, passport_no, staff').eq('country', selectedCountry).order('id', { ascending: false });
        if (user.role !== 'Admin' && user.role !== 'HR') ownPassportQuery.in('staff', ownIdentities.length ? ownIdentities : ['__NO_STAFF_IDENTITY__']);
        const [catRes, staffRes, allPassRes] = await Promise.all([
            supabase.from('work_categories').select('*').eq('country', selectedCountry).abortSignal(controller.signal),
            user.role === 'Admin' || user.role === 'HR' ? supabase.from('staff_list').select('name, username').abortSignal(controller.signal) : Promise.resolve({ data: [] }),
            ownPassportQuery.abortSignal(controller.signal)
        ]);
        if(controller.signal.aborted)return;
        setCategoriesList((catRes.data || []).map(workCategory));
        setStaffList(staffRes.data || []);
        setAllPassportsForRef(allPassRes.data || []);
    };
    void loadMetadata();
    return()=>controller.abort();
  }, [router, selectedCountry, fetchStats,revision]);

  const fetchData = useCallback(async () => {
    dataRequest.current?.abort();
    if (!currentUser) return;
    const controller=new AbortController();dataRequest.current=controller;
    const sessionUser = currentUser;
    const from = page * ITEMS_PER_PAGE;
    const to = from + ITEMS_PER_PAGE - 1;

    let query = supabase.from('passport_list')
        .select('id, unique_id, name, passport_no, mobile, category, staff, due, status, amount, paid, date, age, referred_by, is_free_medical, takamol_status', { count: 'estimated' })
        .eq('country', selectedCountry)
        .or('age.neq.9999,age.is.null');

    if (statusFilter === "Active") {
        query = query.in('status', ['Active', 'Pending']);
    } else if (statusFilter === "Processing") {
        query = query.in('status', ['Visa Requested', 'Processing']);
    } else if (statusFilter === "Issued") {
        query = query.in('status', ['Visa Issued', 'Issued']);
    } else if (statusFilter === "Delivered") {
        query = query.eq('status', 'Delivered');
    }

    if (debouncedSearchTerm) {
        query = query.or(`unique_id.ilike.%${debouncedSearchTerm}%,name.ilike.%${debouncedSearchTerm}%,passport_no.ilike.%${debouncedSearchTerm}%`);
    }

    if (sessionUser.role !== "Admin" && sessionUser.role !== "HR") {
        const identities = passportStaffIdentities(sessionUser);
        query = query.in('staff', identities.length ? identities : ['__NO_STAFF_IDENTITY__']);
    } else if (selectedStaff) {
        const staffDataObj = staffList.find((s) => s.name === selectedStaff);
        const u = staffDataObj?.username || selectedStaff;
        query = query.or(`staff.ilike.%${selectedStaff}%,staff.ilike.%${u}%`);
    }

    return query.order('id', { ascending: false }).range(from, to).abortSignal(controller.signal).then(({data, count, error}) => {
    if(controller.signal.aborted)return;
    if(error||!data){setReadError('Could not load passports. Please try again.');return;}
    setPassports(data.map(passportRecord));
    setTotalCount(count || 0);setTableReady(true);
    });
  }, [page, debouncedSearchTerm, selectedStaff, selectedCountry, staffList, statusFilter, currentUser]);

  useEffect(()=>()=>dataRequest.current?.abort(),[]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearchTerm(searchTerm), 400);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    // Only typed search waits; opening the page, pagination and filters load now.
    // A page reset while typing must not fetch the previous search term.
    if (searchTerm === debouncedSearchTerm) void fetchData();
  }, [fetchData, searchTerm, debouncedSearchTerm]);

  const handleViewScan = async (id: number) => {
    setLoadingScan(true);
    setIsViewModalOpen(true);
    setSelectedScan(null);
    const { data } = await supabase.from('passport_list').select('passport_scan').eq('id', id).single();
    if (data?.passport_scan) setSelectedScan(data.passport_scan);
    setLoadingScan(false);
  };

  const handleOpenEdit = async (item: PassportRecord) => {
    const { data } = await supabase.from('passport_list').select('*').eq('id', item.id).single();
    if (data) {
        setEditData(passportRecord(data));
        setIsModalOpen(true);
    }
  };

  return <PassportListView company="alislah" loading={!currentUser||!statsReady||!tableReady} error={readError} fetchStats={() => { if (currentUser) void fetchStats(currentUser); }} onRetry={()=>{setReadError("");setCurrentUser(null);setStatsReady(false);setTableReady(false);setRevision(value=>value+1);}} {...{statusFilter,setStatusFilter,setPage,currentUser,selectedStaff,setSelectedStaff,staffList,searchTerm,setSearchTerm,setEditData,setIsModalOpen,stats,passports,totalCount,page,isNewEntry,handleViewScan,handleOpenEdit,isModalOpen,fetchData,editData,categoriesList,allPassportsForRef,selectedCountry,isViewModalOpen,setIsViewModalOpen,loadingScan,selectedScan}}/>;
}
