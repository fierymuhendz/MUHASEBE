/* Cari sayfalarında ortak küçük parçalar. */
import type { ComponentType } from 'react';
import { CARI_TUR_ETIKET, formatMoney, type CariIslemTuru, type CariKart, type CariTur } from '@muhasebe/shared';
import {
  ArrowDownLeftIcon,
  ArrowUpRightIcon,
  ChequeIcon,
  FileIcon,
  InvoiceIcon,
  SwapIcon,
} from '@/components/icons';

export const TUR_STIL: Record<CariTur, { dot: string; chip: string; avatar: string }> = {
  musteri: { dot: 'bg-brand-500', chip: 'bg-brand-50 text-brand-700 ring-brand-500/15', avatar: 'from-brand-500 to-indigo-500' },
  tedarikci: { dot: 'bg-violet-500', chip: 'bg-violet-50 text-violet-700 ring-violet-500/15', avatar: 'from-violet-500 to-fuchsia-500' },
  personel: { dot: 'bg-emerald-500', chip: 'bg-emerald-50 text-emerald-700 ring-emerald-500/15', avatar: 'from-emerald-400 to-teal-500' },
  arac: { dot: 'bg-sky-500', chip: 'bg-sky-50 text-sky-700 ring-sky-500/15', avatar: 'from-sky-400 to-cyan-500' },
  fason: { dot: 'bg-amber-500', chip: 'bg-amber-50 text-amber-700 ring-amber-500/20', avatar: 'from-amber-400 to-orange-500' },
  gider: { dot: 'bg-rose-500', chip: 'bg-rose-50 text-rose-700 ring-rose-500/15', avatar: 'from-rose-400 to-pink-500' },
  gelir: { dot: 'bg-lime-500', chip: 'bg-lime-50 text-lime-700 ring-lime-500/20', avatar: 'from-lime-400 to-green-500' },
  sube: { dot: 'bg-slate-500', chip: 'bg-slate-100 text-slate-700 ring-slate-500/15', avatar: 'from-slate-500 to-slate-700' },
};

export function TurBadge({ tur }: { tur: CariTur }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${TUR_STIL[tur].chip}`}>
      <span className={`size-1.5 rounded-full ${TUR_STIL[tur].dot}`} />
      {CARI_TUR_ETIKET[tur]}
    </span>
  );
}

export const cariAdi = (c: Pick<CariKart, 'ad' | 'soyad'>) => (c.soyad ? `${c.ad} ${c.soyad}` : c.ad);

export function basHarfler(c: Pick<CariKart, 'ad' | 'soyad'>) {
  const parts = cariAdi(c).split(/\s+/).filter((p) => /\p{L}/u.test(p[0] ?? ''));
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toLocaleUpperCase('tr-TR');
}

export function CariAvatar({ cari, size = 'md' }: { cari: CariKart; size?: 'md' | 'lg' }) {
  const cls = size === 'lg' ? 'size-14 rounded-2xl text-lg' : 'size-9 rounded-xl text-xs';
  return (
    <span className={`grid shrink-0 place-items-center bg-gradient-to-br font-semibold text-white shadow-sm ${TUR_STIL[cari.tur].avatar} ${cls}`}>
      {basHarfler(cari)}
    </span>
  );
}

/** Bakiye gösterimi: (B) borçlu = bize borçlu, (A) alacaklı. */
export function Bakiye({ kurus, className = '' }: { kurus: number; className?: string }) {
  if (kurus === 0) return <span className={`text-slate-400 tabular-nums ${className}`}>{formatMoney(0)}</span>;
  const borclu = kurus > 0;
  return (
    <span className={`tabular-nums ${borclu ? 'text-emerald-700' : 'text-rose-700'} ${className}`}>
      {formatMoney(Math.abs(kurus))}
      <span className="ml-1 text-[11px] font-semibold opacity-70">{borclu ? '(B)' : '(A)'}</span>
    </span>
  );
}

/** Türkçe küçük harf + aksan duyarlı arama. */
export const trLower = (s: string) => s.toLocaleLowerCase('tr-TR');
export const trCompare = (a: string, b: string) => a.localeCompare(b, 'tr-TR', { sensitivity: 'base' });

type IconC = ComponentType<{ className?: string }>;
export const ISLEM_STIL: Record<CariIslemTuru, { icon: IconC; tone: string }> = {
  devir: { icon: FileIcon, tone: 'bg-slate-100 text-slate-600' },
  tahsilat: { icon: ArrowDownLeftIcon, tone: 'bg-emerald-50 text-emerald-600' },
  odeme: { icon: ArrowUpRightIcon, tone: 'bg-rose-50 text-rose-600' },
  'borc-dekontu': { icon: SwapIcon, tone: 'bg-indigo-50 text-indigo-600' },
  'alacak-dekontu': { icon: SwapIcon, tone: 'bg-fuchsia-50 text-fuchsia-600' },
  'satis-faturasi': { icon: InvoiceIcon, tone: 'bg-brand-50 text-brand-600' },
  'alis-faturasi': { icon: InvoiceIcon, tone: 'bg-violet-50 text-violet-600' },
  'satis-iade-faturasi': { icon: InvoiceIcon, tone: 'bg-amber-50 text-amber-600' },
  'alis-iade-faturasi': { icon: InvoiceIcon, tone: 'bg-orange-50 text-orange-600' },
  'mustahsil-makbuzu': { icon: InvoiceIcon, tone: 'bg-lime-50 text-lime-700' },
  'perakende-satis-faturasi': { icon: InvoiceIcon, tone: 'bg-cyan-50 text-cyan-700' },
  'perakende-satis-iade-faturasi': { icon: InvoiceIcon, tone: 'bg-rose-50 text-rose-600' },
  'cek-giris': { icon: ChequeIcon, tone: 'bg-teal-50 text-teal-600' },
  'cek-cikis': { icon: ChequeIcon, tone: 'bg-pink-50 text-pink-600' },
};

export function IslemSimge({ tur, className = 'size-9' }: { tur: CariIslemTuru; className?: string }) {
  const { icon: Icon, tone } = ISLEM_STIL[tur];
  return (
    <span className={`grid shrink-0 place-items-center rounded-xl ${tone} ${className}`}>
      <Icon className="size-[18px]" />
    </span>
  );
}
