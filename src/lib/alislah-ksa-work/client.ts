'use client';

import {useCallback, useRef} from 'react';
import {isReadOnlyPreview, supabase} from '@/lib/supabase';

export interface KsaRepresentative {
  whatsapp: string | null;
  whatsappConsent: boolean;
  whatsappConsentAt: string|null;
  name: string;
  workRate: number;
  kafalaRate: number;
  revision: number;
  total: number;
  workCount: number;
  kafalaCount: number;
  bill: number;
  paid: number;
  due: number;
}

export interface KsaPassenger {
  key: string;
  name: string;
  passportNo: string;
  staff: string | null;
  office: string | null;
  passportId: number | null;
  processingPassportId: string | null;
  representative: string;
  flightAt: string | null;
  iqama: string | null;
  received: boolean;
  working: boolean;
  completed: boolean;
  left: boolean;
  revision: number;
  workCost: number;
  kafalaCost: number;
  totalBill: number;
  assistance: number;
  legacy: boolean;
  legacyKafalaUnbilled: boolean;
  iqamaIssued: boolean;
}

export interface KsaFlight {
  notifications: {kind:'ticket'|'arrival';role:'staff'|'passenger'|'saudi_rep';state:string;dueAt:string;revoked:boolean}[];
  arrivalAt: string | null;
  departureAirport: string | null;
  arrivalAirport: string | null;
  assignmentVersion: number | null;
  key: string;
  name: string;
  passportNo: string;
  staff: string | null;
  office: string | null;
  passportId: number | null;
  processingPassportId: string | null;
  manpowerId: string;
  revision: number;
  representative: string | null;
  flightAt: string | null;
  ticketPath: string | null;
  ticketName: string | null;
  locked: boolean;
}

export interface KsaPayment {
  representative: string;
  amount: number;
  date: string;
  method: string | null;
  note: string | null;
  slipPath: string | null;
  slipName: string | null;
}

export interface KsaSnapshot {
  company: 'alislah';
  country: 'Saudi Arabia';
  representatives: KsaRepresentative[];
  passengers: KsaPassenger[];
  flights: KsaFlight[];
  payments: KsaPayment[];
  evidence: {id:string;key:string;kind:'iqama'|'kafala';path:string;name:string;createdAt:string}[];
  history: {key: string; action: string; createdAt: string; details: Record<string, unknown>}[];
}

function rpcFailure(error: {message: string; code?: string}): Error {
  if (error.code === '42501') return new Error('Master access is required. · Master অনুমতি প্রয়োজন।');
  if (/DUE|OVERPAY|ADVANCE/i.test(error.message)) return new Error('Check the current balance and amount. · বকেয়া ও টাকার অঙ্ক মিলিয়ে দেখুন।');
  if (/DUPLICATE|ALREADY_EXISTS/i.test(error.message)) return new Error('This record already exists. · এই রেকর্ড আগে থেকেই আছে।');
  if (/CHANGED|REVISION|STALE|CONFLICT/i.test(error.message)) return new Error('This record changed. Refresh before saving. · তথ্য বদলেছে। রিফ্রেশ করুন।');
  if (/INVALID|REQUIRED|NOT_READY|NOT_ALLOWED|LOCKED/i.test(error.message)) return new Error('Check the fields and current status. · তথ্য ও বর্তমান ধাপ যাচাই করুন।');
  return new Error('The ledger did not confirm the request. Refresh or retry. · অনুরোধটি নিশ্চিত হয়নি। রিফ্রেশ করে দেখুন।');
}

export async function readKsaWork(): Promise<KsaSnapshot> {
  const {data, error} = await supabase.rpc('alislah_ksa_work_read');
  if (error) throw rpcFailure(error);
  if (!data || data.company !== 'alislah' || data.country !== 'Saudi Arabia' ||
    ![data.representatives, data.passengers, data.payments, data.history, data.flights, data.evidence].every(Array.isArray)) {
    throw new Error('Could not verify the AL ISLAH KSA ledger.');
  }
  return data as KsaSnapshot;
}

export async function saveKsaWork(requestId: string, action: string, input: Record<string, unknown>): Promise<void> {
  if (isReadOnlyPreview || process.env.NEXT_PUBLIC_VERCEL_ENV==='preview') throw new Error('Preview is read only.');
  const {data, error} = await supabase.rpc('alislah_ksa_work_save', {
    p_request_id: requestId, p_action: action, p_input: input,
  });
  if (error) throw rpcFailure(error);
  if (data?.ok !== true) throw new Error('The ledger did not confirm this change.');
}

export function useKsaCommand() {
  const requestIds = useRef(new Map<string, string>());
  return useCallback(async (action: string, input: Record<string, unknown>) => {
    const signature = JSON.stringify([action, input]);
    const requestId = requestIds.current.get(signature) ?? crypto.randomUUID();
    requestIds.current.set(signature, requestId);
    await saveKsaWork(requestId, action, input);
    requestIds.current.delete(signature);
  }, []);
}
