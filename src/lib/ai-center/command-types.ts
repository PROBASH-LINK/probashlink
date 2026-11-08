import type { MedicalCheckState, MedicalEnqueueResult } from '@/lib/medical-reports/types';
export type CommandSource = { label: string; href: string; detail?: string };
export type CommandHandoff = { kind: 'passport-summary'; passportNumber: string };
export type CommandApproval = { token: string; requestId: string; expiresAt: string };
export type CommandAction =
  | { kind: 'followup'; leadId: number; leadName: string; assignedTo: string; currentDate: string | null; nextDate: string; reason: string }
  | { kind: 'chat_fallback'; conversationId: string; contactName: string; leadId: number; assignedTo: string; currentPaused: boolean; nextPaused: boolean; reason: string }
  | { kind: 'whatsapp'; to: string; conversationId: string; contactName: string; text: string; reason: string };
export type CommandReply = {
  reply: string;
  mode: 'answer' | 'draft' | 'clarification';
  checkedAt: string;
  sources: CommandSource[];
  action?: CommandAction;
  approval?: CommandApproval;
  handoff?: CommandHandoff;
  suggestions?: string[];
  medicalCheck?: MedicalEnqueueResult;
  medicalCheckState?: MedicalCheckState;
};
export type CommandTurn = { role: 'user' | 'ai'; text: string };
export type CommandResult = { success: boolean; status: string; message: string; reference?: string };
