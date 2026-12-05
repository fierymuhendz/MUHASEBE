/* Kasa sayfalarında ortak küçük parçalar. */
import type { ComponentType } from 'react';
import { KASA_ISLEM_YON, formatMoney, type KasaIslemTuru } from '@muhasebe/shared';
import { ArrowDownLeftIcon, ArrowUpRightIcon, BankIcon, ChequeIcon, FileIcon, InvoiceIcon } from '@/components/icons';

type IconC = ComponentType<{ className?: string }>;

export const KASA_ISLEM_STIL: Record<KasaIslemTuru, { icon: IconC; tone: string }> = {
  devir: { icon: FileIcon, tone: 'bg-slate-100 text-slate-600' },
  'cari-tahsilat': { icon: ArrowDownLeftIcon, tone: 'bg-emerald-50 text-emerald-600' },
  'cari-odeme': { icon: ArrowUpRightIcon, tone: 'bg-rose-50 text-rose-600' },
  'bankaya-yatirilan': { icon: BankIcon, tone: 'bg-sky-50 text-sky-600' },
  'bankadan-cekilen': { icon: BankIcon, tone: 'bg-indigo-50 text-indigo-600' },
  'cek-tahsilat': { icon: ChequeIcon, tone: 'bg-teal-50 text-teal-600' },
  'cek-odeme': { icon: ChequeIcon, tone: 'bg-pink-50 text-pink-600' },
  'perakende-satis': { icon: InvoiceIcon, tone: 'bg-cyan-50 text-cyan-700' },
  'perakende-iade': { icon: InvoiceIcon, tone: 'bg-orange-50 text-orange-600' },
  'diger-giris': { icon: ArrowDownLeftIcon, tone: 'bg-slate-100 text-slate-600' },
  'diger-cikis': { icon: ArrowUpRightIcon, tone: 'bg-slate-100 text-slate-600' },
};

export function KasaIslemSimge({ tur, className = 'size-9' }: { tur: KasaIslemTuru; className?: string }) {
  const { icon: Icon, tone } = KASA_ISLEM_STIL[tur];
  return (
    <span className={`grid shrink-0 place-items-center rounded-xl ${tone} ${className}`}>
      <Icon className="size-[18px]" />
    </span>
  );
}

/** Kasa bakiyesi: kasa normalde borç bakiyelidir; eksi olursa kırmızı. */
export function KasaTutar({ kurus, className = '' }: { kurus: number; className?: string }) {
  return <span className={`tabular-nums ${kurus < 0 ? 'text-rose-700' : 'text-slate-900'} ${className}`}>{formatMoney(kurus)}</span>;
}

export const kasaYonEtiket = (tur: KasaIslemTuru) => (KASA_ISLEM_YON[tur] === 'giris' ? 'Giriş' : 'Çıkış');
