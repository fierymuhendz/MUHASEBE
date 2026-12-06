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
  musteri: { dot: 'bg-brand-500', chip: 'bg-slate-100 text-slate-700 ring-slate-500/10', avatar: 'bg-slate-100 text-slate-600' },
  tedarikci: { dot: 'bg-violet-500', chip: 'bg-slate-100 text-slate-700 ring-slate-500/10', avatar: 'bg-slate-100 text-slate-600' },
  personel: { dot: 'bg-emerald-500', chip: 'bg-slate-100 text-slate-700 ring-slate-500/10', avatar: 'bg-slate-100 text-slate-600' },
  arac: { dot: 'bg-sky-500', chip: 'bg-slate-100 text-slate-700 ring-slate-500/10', avatar: 'bg-slate-100 text-slate-600' },
  fason: { dot: 'bg-amber-500', chip: 'bg-slate-100 text-slate-700 ring-slate-500/10', avatar: 'bg-slate-100 text-slate-600' },
  gider: { dot: 'bg-rose-500', chip: 'bg-slate-100 text-slate-700 ring-slate-500/10', avatar: 'bg-slate-100 text-slate-600' },
  gelir: { dot: 'bg-lime-500', chip: 'bg-slate-100 text-slate-700 ring-slate-500/10', avatar: 'bg-slate-100 text-slate-600' },
  sube: { dot: 'bg-slate-500', chip: 'bg-slate-100 text-slate-700 ring-slate-500/10', avatar: 'bg-slate-100 text-slate-600' },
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
    <span className={`grid shrink-0 place-items-center font-semibold ${TUR_STIL[cari.tur].avatar} ${cls}`}>
      {basHarfler(cari)}
    </span>
  );
}

/**
 * Bakiye gösterimi: B = borçlu (bize borçlu), A = alacaklı (biz borçluyuz).
 * Yön renkle değil okunur bir harf rozetiyle verilir; yeşil/kırmızı uygulamada giriş/çıkış anlamında kalır.
 */
export function Bakiye({ kurus, className = '' }: { kurus: number; className?: string }) {
  if (kurus === 0) return <span className={`text-slate-400 tabular-nums ${className}`}>{formatMoney(0)}</span>;
  const borclu = kurus > 0;
  return (
    <span className={`inline-flex items-baseline gap-1.5 text-slate-900 tabular-nums ${className}`}>
      {formatMoney(Math.abs(kurus))}
      <span
        title={borclu ? 'Borçlu: cari bize borçlu' : 'Alacaklı: biz cariye borçluyuz'}
        className={`inline-grid min-w-5 place-items-center self-center rounded px-1 text-xs leading-5 font-semibold ${borclu ? 'bg-sky-50 text-sky-800 ring-1 ring-sky-600/15' : 'bg-amber-50 text-amber-800 ring-1 ring-amber-600/20'}`}
      >
        {borclu ? 'B' : 'A'}
      </span>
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
  'borc-dekontu': { icon: SwapIcon, tone: 'bg-slate-100 text-slate-600' },
  'alacak-dekontu': { icon: SwapIcon, tone: 'bg-slate-100 text-slate-600' },
  'satis-faturasi': { icon: InvoiceIcon, tone: 'bg-slate-100 text-slate-600' },
  'alis-faturasi': { icon: InvoiceIcon, tone: 'bg-slate-100 text-slate-600' },
  'satis-iade-faturasi': { icon: InvoiceIcon, tone: 'bg-slate-100 text-slate-600' },
  'alis-iade-faturasi': { icon: InvoiceIcon, tone: 'bg-slate-100 text-slate-600' },
  'mustahsil-makbuzu': { icon: InvoiceIcon, tone: 'bg-slate-100 text-slate-600' },
  'perakende-satis-faturasi': { icon: InvoiceIcon, tone: 'bg-slate-100 text-slate-600' },
  'perakende-satis-iade-faturasi': { icon: InvoiceIcon, tone: 'bg-slate-100 text-slate-600' },
  'cek-giris': { icon: ChequeIcon, tone: 'bg-slate-100 text-slate-600' },
  'cek-cikis': { icon: ChequeIcon, tone: 'bg-slate-100 text-slate-600' },
};

export function IslemSimge({ tur, className = 'size-9' }: { tur: CariIslemTuru; className?: string }) {
  const { icon: Icon, tone } = ISLEM_STIL[tur];
  return (
    <span className={`grid shrink-0 place-items-center rounded-xl ${tone} ${className}`}>
      <Icon className="size-[18px]" />
    </span>
  );
}
