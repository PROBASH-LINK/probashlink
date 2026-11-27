import { withdrawalProofDependencies } from '@/lib/documents/legacy-server';
import { saveWithdrawalProof } from '@/lib/documents/withdrawal-proof';

export const maxDuration = 60;
export const POST = (request: Request) => saveWithdrawalProof(request, withdrawalProofDependencies);
