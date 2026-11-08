import type { SupabaseClient } from '@supabase/supabase-js';

type WorkCostClient = Pick<SupabaseClient, 'from'>;
type WorkCostRow = {
    id: number | string;
    passport_id: number | string;
    country: string | null;
    job_arrangement_cost: number | null;
    other_costs: number | null;
    is_locked: boolean | null;
};

function costFailure(error: unknown, reading = false): Error {
    const details = error as { code?: string; message?: string } | null;
    if (/COST_LOCKED/i.test(details?.message || '')) {
        return new Error('এই Costing লক করা আছে। আনলক করার অনুমতি ছাড়া খরচ পরিবর্তন করা যাবে না।');
    }
    if (/COST_COUNTRY_MISMATCH|COST_REQUIRES_REVIEW/i.test(details?.message || '')) {
        return new Error('Costing-এর বর্তমান তথ্য মিলছে না। হিসাব পর্যালোচনা করে সঠিক দেশের তালিকা থেকে আবার খুলুন।');
    }
    if (details?.code === '42501') {
        return new Error('এই খরচ দেখা বা পরিবর্তনের অনুমতি নেই। আপনার অনুমতি যাচাই করুন।');
    }
    if (details?.code === '23505') {
        return new Error('Costing ইতিমধ্যে তৈরি হয়েছে। বর্তমান তথ্য আবার খুলে দেখে চেষ্টা করুন।');
    }
    if (reading) {
        return new Error('বর্তমান Costing পড়া যায়নি। কোনো খরচ সংরক্ষণ করা হয়নি; আবার চেষ্টা করুন।');
    }
    return new Error('খরচ সংরক্ষণ নিশ্চিত করা যায়নি। বর্তমান Costing যাচাই করে আবার চেষ্টা করুন।');
}

export async function readWorkCosts(client: WorkCostClient, passportId: number | string): Promise<WorkCostRow | null> {
    try {
        const { data, error } = await client.from('passport_costs')
            .select('id, passport_id, country, job_arrangement_cost, other_costs, is_locked')
            .eq('passport_id', passportId).maybeSingle();
        if (error) throw error;
        return data as WorkCostRow | null;
    } catch (error) {
        throw costFailure(error, true);
    }
}

export function assertWorkCostCountry(passportCountry: unknown, selectedCountry: string): asserts passportCountry is string {
    if (typeof passportCountry !== 'string' || passportCountry !== selectedCountry) {
        throw new Error('দেশ পরিবর্তন হয়েছে অথবা পাসপোর্টের দেশ মিলছে না। সঠিক দেশের তালিকা থেকে আবার খুলুন।');
    }
}

function costAmount(value: string | number): number {
    const amount = typeof value === 'string' && !value.trim() ? 0 : Number(value);
    if (!Number.isFinite(amount) || amount < 0) {
        throw new Error('খরচের ঘরে শূন্য অথবা সঠিক ধনাত্মক সংখ্যা লিখুন।');
    }
    return amount;
}

export async function saveWorkCosts(client: WorkCostClient, input: {
    passportId: number | string;
    passportCountry: unknown;
    selectedCountry: string;
    jobCost: string | number;
    otherCost: string | number;
    updatedBy: string;
}) {
    assertWorkCostCountry(input.passportCountry, input.selectedCountry);
    const jobCost = costAmount(input.jobCost);
    const otherCost = costAmount(input.otherCost);
    const existingCost = await readWorkCosts(client, input.passportId);
    if (existingCost) {
        assertWorkCostCountry(existingCost.country, input.passportCountry);
        if (existingCost.is_locked) throw costFailure({ message: 'COST_LOCKED' });
    }

    // Only these work-cost fields belong to this form. The database calculates
    // totals from the current row, so an intervening Money Return is preserved.
    const payload = { job_arrangement_cost: jobCost, other_costs: otherCost, updated_by: input.updatedBy };
    try {
        const query = existingCost
            ? client.from('passport_costs').update(payload).eq('id', existingCost.id).eq('passport_id', input.passportId)
            : client.from('passport_costs').insert({ ...payload, passport_id: input.passportId, country: input.passportCountry });
        const { data, error } = await query.select('id').single();
        if (error || data?.id == null) throw error || new Error('WORK_COST_SAVE_UNCONFIRMED');
        return { id: data.id as number | string, jobCost, otherCost };
    } catch (error) {
        throw costFailure(error);
    }
}
