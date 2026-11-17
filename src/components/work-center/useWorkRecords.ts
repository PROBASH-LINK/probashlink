'use client';

import {useId} from 'react';
import {useQuery, useQueryClient} from '@tanstack/react-query';
import {useRouter} from 'next/navigation';
import {supabase} from '@/lib/supabase';
import type {CompanyPreviewReader} from '@/lib/companies/preview-reader';

type WorkKind = 'medical' | 'bmet' | 'takamol';
export type WorkRecord = {
  id: number; name: string; passport_no: string; staff: string; date: string | null;
  status: string | null; country: string | null;
  medical_status: string | null; medical_fee: string | number | null; medical_progress: string | null;
  bmet_training_status: string | null; manpower_fee: string | number | null; manpower_type: string | null; bmet_progress: string | null;
  takamol_ticket_status: string | null; takamol_fee: string | number | null; takamol_type: string | null; takamol_progress: string | null;
  is_hidden_medical: boolean; is_hidden_bmet: boolean; is_hidden_takamol: boolean;
};

function workRecord(value: unknown): WorkRecord {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('Invalid work record.');
  const row = value as Record<string, unknown>;
  const id = Number(row.id);
  if (!Number.isSafeInteger(id) || id < 1) throw Error('Invalid work record identity.');
  const text = (key: string) => row[key] == null ? null : String(row[key]);
  const amount = (key: string) => typeof row[key] === 'number' || typeof row[key] === 'string' ? row[key] : null;
  return {id, name: text('name') ?? '', passport_no: text('passport_no') ?? '', staff: text('staff') ?? '', date: text('date'), status: text('status'), country: text('country'),
    medical_status: text('medical_status'), medical_fee: amount('medical_fee'), medical_progress: text('medical_progress'),
    bmet_training_status: text('bmet_training_status'), manpower_fee: amount('manpower_fee'), manpower_type: text('manpower_type'), bmet_progress: text('bmet_progress'),
    takamol_ticket_status: text('takamol_ticket_status'), takamol_fee: amount('takamol_fee'), takamol_type: text('takamol_type'), takamol_progress: text('takamol_progress'),
    is_hidden_medical: row.is_hidden_medical === true, is_hidden_bmet: row.is_hidden_bmet === true, is_hidden_takamol: row.is_hidden_takamol === true};
}

const fields = {
  medical: 'medical_status,medical_fee,medical_progress,is_hidden_medical',
  bmet: 'bmet_training_status,manpower_fee,manpower_type,bmet_progress,is_hidden_bmet',
  takamol: 'takamol_ticket_status,takamol_fee,takamol_type,takamol_progress,is_hidden_takamol',
};
type WorkSnapshot = {records: WorkRecord[]; user: {role?: string}};

/** Each company/country gets a separate result; loading never exposes the previous scope's rows. */
export function useWorkRecords(kind: WorkKind, country: string, workspace?: CompanyPreviewReader) {
  const instance = useId(), router = useRouter(), cache = useQueryClient();
  const key = ['work-center', instance, kind, country, workspace?.company ?? null, !!workspace] as const;
  const query = useQuery({queryKey: key, retry: false, refetchOnWindowFocus: false, queryFn: async ({signal}): Promise<WorkSnapshot> => {
    let rows: unknown[];
    let user: WorkSnapshot['user'];
    if (workspace) {
      rows = await workspace.load('passport_list');
      user = {role: 'Admin'};
    } else {
      const session: unknown = JSON.parse(localStorage.getItem('currentUser') || '{}');
      if (!session || typeof session !== 'object' || !('username' in session) || typeof session.username !== 'string' || !session.username) {
        router.push('/management/login');
        throw Error('Sign in to load work records.');
      }
      user = {role: 'role' in session && typeof session.role === 'string' ? session.role : undefined};
      const response = await supabase.from('passport_list').select(`id,name,passport_no,staff,date,status,country,${fields[kind]}`).eq('country', country).order('id', {ascending: false}).abortSignal(signal);
      if (response.error) throw response.error;
      rows = response.data ?? [];
    }
    const records = rows.map(workRecord).filter(row => row.country === country && !row[`is_hidden_${kind}`] && (kind === 'medical' || (kind === 'bmet' ? !!row.bmet_training_status : !!row.takamol_ticket_status)));
    return {records: workspace ? records.map(row => ({...row, [`${kind}_progress`]: row[`${kind}_progress`] ?? 'Unrecorded'})) : records, user};
  }});
  function setRequests(update: (rows: WorkRecord[]) => WorkRecord[]) {
    cache.setQueryData<WorkSnapshot>(key, previous => previous ? {...previous, records: update(previous.records)} : previous);
  }
  return {requests: query.data?.records ?? [], currentUser: query.data?.user ?? null, loading: query.isFetching, loadError: query.isError ? 'Could not load work records. Please retry.' : '', fetchRequests: () => query.refetch(), setRequests};
}
