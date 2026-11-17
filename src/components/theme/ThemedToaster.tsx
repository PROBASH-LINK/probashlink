'use client';
import { Toaster as HotToaster, type ToasterProps } from 'react-hot-toast';

export function Toaster({ toastOptions, ...props }: ToasterProps) {
  return <HotToaster {...props} toastOptions={{ ...toastOptions, style: { background: 'var(--surface-white)', color: 'var(--foreground)', border: '1px solid var(--line-slate-200)', ...toastOptions?.style } }} />;
}
