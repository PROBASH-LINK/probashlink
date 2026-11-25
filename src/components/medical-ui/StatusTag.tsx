import { CircleAlert, CircleCheck, CircleHelp, Clock3, Info } from 'lucide-react';
import type { ReactNode } from 'react';
import styles from './dashboard.module.css';

const statusIcons = {
  success: CircleCheck,
  info: Info,
  warn: Clock3,
  danger: CircleAlert,
  neutral: CircleHelp,
};

type Tone = keyof typeof statusIcons;

export default function StatusTag({ tone, children }: { tone: Tone; children: ReactNode }) {
  const Icon = statusIcons[tone];
  return <span className={styles.tag} data-medical-tone={tone}><Icon aria-hidden="true" size={16}/>{children}</span>;
}
