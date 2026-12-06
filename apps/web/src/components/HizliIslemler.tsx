/* Sık yapılan işlemler: ana ekrandaki kısayollar ve mobil "+" paneli aynı listeyi kullanır.
   Hedef sayfa `?yeni=` parametresiyle ilgili formu hemen açar (lib/yeniParam.ts). */
import { Link } from 'react-router-dom';
import { ArrowDownLeftIcon, ArrowUpRightIcon, ChequeIcon, InvoiceIcon, UsersIcon } from '@/components/icons';
import type { NavIcon } from '@/navigation';

export const HIZLI_ISLEMLER: { to: string; etiket: string; Simge: NavIcon }[] = [
  { to: '/faturalar?yeni=satis-faturasi', etiket: 'Yeni fatura', Simge: InvoiceIcon },
  { to: '/kasa?yeni=tahsilat', etiket: 'Kasa tahsilatı', Simge: ArrowDownLeftIcon },
  { to: '/kasa?yeni=odeme', etiket: 'Kasa ödemesi', Simge: ArrowUpRightIcon },
  { to: '/cek?yeni=giris', etiket: 'Çek girişi', Simge: ChequeIcon },
  { to: '/cari?yeni=1', etiket: 'Yeni cari', Simge: UsersIcon },
];

/** Ana ekrandaki hızlı işlem düğmeleri. */
export function HizliIslemDugmeleri() {
  return (
    <div className="flex flex-wrap gap-2">
      {HIZLI_ISLEMLER.map((h) => (
        <Link
          key={h.to}
          to={h.to}
          className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 shadow-xs hover:border-slate-300 hover:bg-slate-50"
        >
          <h.Simge className="size-4 text-slate-500" />
          {h.etiket}
        </Link>
      ))}
    </div>
  );
}
