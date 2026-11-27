import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import {
  medicalPreviewEnabled,
  medicalPreviewOrders,
  medicalPreviewPartnerTasks,
  type MedicalRole,
} from '@/lib/medical/foundation';
import MedicalCommand from './MedicalCommand';
import PartnerTask from './PartnerTask';
import { areas, personas } from './medical-navigation';
import { readMedicalPreferences } from '@/lib/medical/ui-preferences-server';
import { MedicalPreferencesProvider } from '@/components/medical-ui/MedicalPreferences';

export const metadata: Metadata = {
  title: { absolute: 'Medical Command Center | PROBASH LINK' },
  robots: { index: false, follow: false },
};

type Query = Record<string, string | string[] | undefined>;
export default async function MedicalDashboard({
  searchParams,
}: {
  searchParams: Promise<Query>;
}) {
  if (!medicalPreviewEnabled((await headers()).get('host') ?? '')) notFound();
  const query = await searchParams;
  const person = query.role ?? 'manager';
  if (typeof person !== 'string' || !Object.hasOwn(personas, person))
    notFound();
  const role = person as MedicalRole;
  const available = areas.filter((area) =>
    (area.roles as readonly MedicalRole[]).includes(role),
  );
  const area = available.find(
    (item) => item.id === (query.area ?? personas[role].home),
  );
  if (!area) notFound();
  const orders = medicalPreviewOrders(role);
  const selected = orders.find((order) => order.id === query.order)?.id;
  if (query.order !== undefined && (!selected || area.id !== 'orders'))
    notFound();
  const { lang, theme } = await readMedicalPreferences(query.lang);
  return (
    <MedicalPreferencesProvider lang={lang} theme={theme}>
    <MedicalCommand
      key={[role, area.id, selected].join(':')}
      role={role}
      area={area.id}
      available={available.map((item) => item.id)}
      orders={orders}
      selected={selected}
    >
      {role === 'partner' &&
        medicalPreviewPartnerTasks()
          .filter((task) => !selected || task.orderId === selected)
          .map((task) => <PartnerTask key={task.id} task={task} />)}
    </MedicalCommand>
    </MedicalPreferencesProvider>
  );
}
