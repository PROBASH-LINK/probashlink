'use client';

import {useEffect, useState} from 'react';
import {companies, isCompanyId, type CompanyId} from '@/lib/master-dashboard/companies';
import {employeeRoleLabel, type StaffLanguage} from '@/lib/master-staff/model';
import styles from './staff.module.css';

type StaffRow = {name: string; role: string; owner: boolean; agency: CompanyId};
type DirectoryResult = {filter: string; rows: StaffRow[] | null};

export default function CentralStaffDirectory({language}: {language: StaffLanguage}) {
  const t = (bn: string, en: string) => language === 'bn' ? bn : en;
  const [agency, setAgency] = useState<CompanyId | 'all'>('all');
  const [name, setName] = useState('');
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<DirectoryResult>();
  const filter = `${agency}:${revision}`;

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/admin/staff/directory?company=${agency}`, {signal: controller.signal, cache: 'no-store'})
      .then(async response => {
        if (!response.ok) throw new Error('Directory unavailable');
        const {rows}: {rows: StaffRow[]} = await response.json();
        if (!controller.signal.aborted) setResult({filter, rows});
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({filter, rows: null});
      });
    return () => controller.abort();
  }, [agency, filter]);

  const query = name.trim().normalize('NFC').toLowerCase();
  const current = result?.filter === filter ? result : undefined;
  const rows = current?.rows?.filter(row => row.name?.normalize('NFC').toLowerCase().includes(query))
    .sort((left, right) => left.name.localeCompare(right.name, language));

  return (
    <section className={`${styles.staff} ${styles.directory}`}>
      <header className={styles.heading}>
        <h2>{t('PROBASH LINK-এর স্টাফ', 'PROBASH LINK Staff')}</h2>
      </header>
      <div className={styles.directoryFilters}>
        <label>
          {t('নাম দিয়ে খুঁজুন', 'Search by name')}
          <input type="search" value={name} onChange={event => setName(event.target.value)} />
        </label>
        <label>
          {t('এজেন্সি', 'Agency')}
          <select value={agency} onChange={event => {
            const value = event.target.value;
            if (value === 'all' || isCompanyId(value)) setAgency(value);
          }}>
            <option value="all">{t('সব এজেন্সি', 'All agencies')}</option>
            {Object.values(companies).map(company => <option key={company.id} value={company.id}>{company.name}</option>)}
          </select>
        </label>
      </div>
      {!current ? <p role="status">{t('স্টাফ তালিকা আনা হচ্ছে…', 'Loading staff…')}</p>
        : !rows ? <div role="alert">
          <p>{t('স্টাফ তালিকা পাওয়া যায়নি।', 'Staff directory is unavailable.')}</p>
          <button className={styles.primary} onClick={() => setRevision(value => value + 1)}>{t('আবার চেষ্টা করুন', 'Retry')}</button>
        </div>
        : rows.length ? <div className={styles.card}>
          <table className={styles.directoryTable}>
            <thead><tr>
              <th scope="col">{t('নাম', 'Name')}</th>
              <th scope="col">{t('পদ', 'Role')}</th>
              <th scope="col">{t('এজেন্সি', 'Agency')}</th>
            </tr></thead>
            <tbody>{rows.map(({name, role, agency, owner}, index) => (
              <tr key={index}>
                <td>{name}</td>
                <td>{employeeRoleLabel(role, owner, language)}</td>
                <td>{companies[agency].name}</td>
              </tr>
            ))}</tbody>
          </table>
        </div> : <p role="status">{t('কোনো স্টাফ পাওয়া যায়নি।', 'No matching staff.')}</p>}
    </section>
  );
}
