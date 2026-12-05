/* Banka sayfalarında ortak küçük parçalar. */
import type { ComponentType } from 'react';
import { formatMoney, type BankaIslemTuru } from '@muhasebe/shared';
import { ArrowDownLeftIcon, ArrowUpRightIcon, CashIcon, ChequeIcon, FileIcon, PercentIcon, SwapIcon } from '@/components/icons';

type IconC = ComponentType<{ className?: string }>;

export const BANKA_ISLEM_STIL: Record<BankaIslemTuru, { icon: IconC; tone: string }> = {
  devir: { icon: FileIcon, tone: 'bg-slate-100 text-slate-600' },
  'para-yatirma': { icon: CashIcon, tone: 'bg-amber-50 text-amber-600' },
  'para-cekme': { icon: CashIcon, tone: 'bg-orange-50 text-orange-600' },
  'virman-gelen': { icon: SwapIcon, tone: 'bg-violet-50 text-violet-600' },
  'virman-giden': { icon: SwapIcon, tone: 'bg-indigo-50 text-indigo-600' },
  'gelen-havale': { icon: ArrowDownLeftIcon, tone: 'bg-emerald-50 text-emerald-600' },
  'giden-havale': { icon: ArrowUpRightIcon, tone: 'bg-rose-50 text-rose-600' },
  masraf: { icon: PercentIcon, tone: 'bg-slate-100 text-slate-600' },
  'cek-odeme': { icon: ChequeIcon, tone: 'bg-pink-50 text-pink-600' },
  'diger-giris': { icon: ArrowDownLeftIcon, tone: 'bg-slate-100 text-slate-600' },
  'diger-cikis': { icon: ArrowUpRightIcon, tone: 'bg-slate-100 text-slate-600' },
};

export function BankaIslemSimge({ tur, className = 'size-9' }: { tur: BankaIslemTuru; className?: string }) {
  const { icon: Icon, tone } = BANKA_ISLEM_STIL[tur];
  return (
    <span className={`grid shrink-0 place-items-center rounded-xl ${tone} ${className}`}>
      <Icon className="size-[18px]" />
    </span>
  );
}

export function BankaTutar({ kurus, className = '' }: { kurus: number; className?: string }) {
  return <span className={`tabular-nums ${kurus < 0 ? 'text-rose-700' : 'text-slate-900'} ${className}`}>{formatMoney(kurus)}</span>;
}

/** Bankaya göre logo rengi (kart ve sekmelerde). */
export function bankaRenk(banka: string) {
  const b = banka.toLocaleLowerCase('tr-TR');
  if (b.includes('garanti')) return 'from-emerald-500 to-teal-600';
  if (b.includes('iş')) return 'from-sky-600 to-blue-700';
  if (b.includes('ziraat')) return 'from-rose-500 to-red-600';
  if (b.includes('yapı') || b.includes('yapi')) return 'from-indigo-500 to-blue-800';
  if (b.includes('akbank')) return 'from-red-500 to-rose-700';
  if (b.includes('vakıf')) return 'from-amber-400 to-yellow-600';
  if (b.includes('halk')) return 'from-blue-500 to-cyan-600';
  return 'from-sky-500 to-indigo-500';
}
