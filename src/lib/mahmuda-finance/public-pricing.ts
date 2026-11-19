import 'server-only';
import {createClient} from '@supabase/supabase-js';
import {businessProject,centralBusinessMode,centralBusinessProject} from '@/lib/companies/business-project';
import {previewRuntime} from '@/lib/security/preview-write-policy';

const feeKeys = ['baseFee', 'medicalFee', 'takamulNormalFee', 'takamulPremiumFee', 'trainingFee', 'manpowerFee'] as const;
export type PublicMahmudaPrices = {policyVersion: string} & Record<typeof feeKeys[number], number>;

/** Anonymous fee projection only. Never use the privileged settlement client here. */
export async function publicMahmudaPrices(): Promise<PublicMahmudaPrices | null> {
  if (process.env.MAHMUDA_FINANCE_ENABLED !== 'true' || previewRuntime(process.env)) return null;
  let config;
  try {
    config = centralBusinessMode(process.env) ? centralBusinessProject(false, process.env) : businessProject('mahmuda', false, process.env);
  } catch { return null; }
  const client = createClient(config.url, config.key, {auth: {persistSession: false, autoRefreshToken: false},
    global: {fetch: (input, init) => fetch(input, {...init, cache:'no-store', redirect:'error'})}});
  const {data, error} = await client.rpc('app_mahmuda_public_pricing');
  if (error || !data || typeof data !== 'object' || Array.isArray(data) || typeof data.policyVersion !== 'string' || !data.policyVersion || data.policyVersion.length > 100) return null;
  if (Object.keys(data).some(field => field !== 'policyVersion' && !feeKeys.some(key => key === field))) return null;
  for (const field of feeKeys) {
    if (typeof data[field] !== 'number' || !Number.isFinite(data[field]) || data[field] <= 0 || data[field] > 10_000_000) return null;
  }
  return {policyVersion: data.policyVersion, baseFee: data.baseFee, medicalFee: data.medicalFee,
    takamulNormalFee: data.takamulNormalFee, takamulPremiumFee: data.takamulPremiumFee,
    trainingFee: data.trainingFee, manpowerFee: data.manpowerFee};
}
