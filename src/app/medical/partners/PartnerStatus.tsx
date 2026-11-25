import { AlertCircle, CircleCheck, Clock3, Info } from 'lucide-react';
import type { ReactNode } from 'react';
import type { PartnerProfile } from '@/lib/medical/partner-registry';
import { stateNames } from './partner-api';
import styles from './partners.module.css';

const glyphs = {
  good: CircleCheck,
  info: Info,
  warning: Clock3,
  danger: AlertCircle,
  neutral: Info,
};
type Tone = keyof typeof glyphs;
const profileTones: Record<PartnerProfile['state'], Tone> = {
  draft: 'neutral',
  submitted: 'info',
  under_review: 'info',
  information_required: 'warning',
  verified: 'good',
  active: 'good',
  unavailable: 'warning',
  suspended: 'danger',
  rejected: 'danger',
  expired: 'warning',
};

export function Status({ tone, children }: { tone: Tone; children: ReactNode }) {
  const Icon = glyphs[tone];
  return <span className={styles.status} data-tone={tone}><Icon size={16} aria-hidden="true"/>{children}</span>;
}

export function ProfileStatus({ state }: { state: PartnerProfile['state'] }) {
  return <Status tone={profileTones[state]}>{stateNames[state]}</Status>;
}
