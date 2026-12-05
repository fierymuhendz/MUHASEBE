/* Stok modülü ortak görsel parçaları. */
import type { ReactNode } from 'react';
import { STOK_HAREKET_ETIKET, STOK_HAREKET_YON, STOK_TUR_ETIKET, formatMiktar, type StokHareketTuru, type StokTur } from '@muhasebe/shared';

export const STOK_TUR_STIL: Record<StokTur, { chip: string; dot: string }> = {
  'ticari-mal': { chip: 'bg-brand-50 text-brand-700 ring-brand-600/15', dot: 'bg-brand-500' },
  mamul: { chip: 'bg-violet-50 text-violet-700 ring-violet-600/15', dot: 'bg-violet-500' },
  hammadde: { chip: 'bg-amber-50 text-amber-700 ring-amber-600/15', dot: 'bg-amber-500' },
  hizmet: { chip: 'bg-slate-100 text-slate-600 ring-slate-500/15', dot: 'bg-slate-400' },
};

export function StokTurBadge({ tur }: { tur: StokTur }) {
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${STOK_TUR_STIL[tur].chip}`}>{STOK_TUR_ETIKET[tur]}</span>;
}

const HAREKET_TON: Record<StokHareketTuru, string> = {
  devir: 'bg-slate-100 text-slate-600',
  alis: 'bg-emerald-50 text-emerald-700',
  mustahsil: 'bg-lime-50 text-lime-700',
  'satis-iade': 'bg-teal-50 text-teal-700',
  'sayim-fazlasi': 'bg-sky-50 text-sky-700',
  satis: 'bg-rose-50 text-rose-700',
  'alis-iade': 'bg-orange-50 text-orange-700',
  fire: 'bg-amber-50 text-amber-700',
};

export function HareketBadge({ tur }: { tur: StokHareketTuru }) {
  const giris = STOK_HAREKET_YON[tur] === 'giris';
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${HAREKET_TON[tur]}`}>
      <span aria-hidden>{giris ? '↓' : '↑'}</span>
      {STOK_HAREKET_ETIKET[tur]}
    </span>
  );
}

/** Miktar + birim; sıfırsa soluk tire. */
export function Miktar({ m, birim, tone = '' }: { m: number; birim?: string; tone?: string }) {
  if (!m) return <span className="text-slate-300">—</span>;
  return (
    <span className={`tabular-nums ${tone}`}>
      {formatMiktar(m)}
      {birim && <span className="ml-1 text-[11px] font-normal text-slate-400">{birim}</span>}
    </span>
  );
}

export function OzetKutu({ icon, tone, label, value, hint }: { icon: ReactNode; tone: string; label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 shadow-sm">
      <span className={`hidden size-9 shrink-0 place-items-center rounded-xl sm:grid ${tone}`}>{icon}</span>
      <div className="min-w-0">
        <p className="text-[11px] leading-tight font-medium text-slate-500 sm:text-xs">{label}</p>
        <p className="truncate text-[15px] font-semibold text-slate-900 tabular-nums sm:text-base">{value}</p>
        {hint && <p className="truncate text-[11px] text-slate-400">{hint}</p>}
      </div>
    </div>
  );
}

export function Chip({ aktif, onClick, label, sayi, dot }: { aktif: boolean; onClick: () => void; label: string; sayi?: number; dot?: string }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={aktif}
      onClick={onClick}
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition ${aktif ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
    >
      {dot && <span className={`size-1.5 rounded-full ${dot}`} />}
      {label}
      {sayi != null && <span className={`tabular-nums ${aktif ? 'text-white/60' : 'text-slate-400'}`}>{sayi}</span>}
    </button>
  );
}

/** "2,5" / "1.250,5" → sayı; geçersiz veya ≤ 0 ise 0. */
export const parseMiktar = (s: string) => {
  const n = Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s);
  return Number.isFinite(n) && n > 0 ? n : 0;
};
