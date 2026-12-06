/* Cari bölümünün üst sekmeleri: cari kartlar ve vade takibi. */
import { useMemo } from 'react';
import { NavLink } from 'react-router-dom';
import { bugunISO } from '@/components/form';
import { useCariStore } from '@/data/cariStore';

export function CariSekmeleri() {
  const store = useCariStore();
  const geciken = useMemo(() => store.faturaTakip(bugunISO()).filter((t) => t.durum === 'vadesi-gelen').length, [store]);
  const sinif = ({ isActive }: { isActive: boolean }) =>
    `inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-sm font-medium transition max-sm:min-h-11 ${isActive ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`;
  return (
    <nav aria-label="Cari bölümü" className="mb-4 inline-flex rounded-xl bg-slate-100 p-1">
      <NavLink to="/cari" end className={sinif}>
        Cari kartlar
      </NavLink>
      <NavLink to="/cari/vade-takibi" className={sinif}>
        Vade takibi
        {geciken > 0 && <span className="rounded-full bg-rose-500 px-1.5 text-xs font-semibold text-white tabular-nums">{geciken}</span>}
      </NavLink>
    </nav>
  );
}
