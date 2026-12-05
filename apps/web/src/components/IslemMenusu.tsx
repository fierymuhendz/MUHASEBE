import type { ReactNode } from 'react';

/** Kasa/banka "Yeni işlem" menülerinde işlem yönü işareti. */
export type IslemYonu = 'giris' | 'cikis' | 'transfer' | 'acilis';

const YON_STILI: Record<IslemYonu, [string, string]> = {
  giris: ['bg-emerald-100 text-emerald-700', '+'],
  cikis: ['bg-rose-100 text-rose-700', '−'],
  transfer: ['bg-violet-100 text-violet-700', '⇄'],
  acilis: ['bg-amber-100 text-amber-700', '+'],
};

/** Yeşil + giriş, kırmızı − çıkış, mor ⇄ hesaplar arası, turuncu + açılış fişi. */
export function YonIsareti({ yon }: { yon: IslemYonu }) {
  const [renk, simge] = YON_STILI[yon];
  return (
    <span aria-hidden className={`grid size-4 shrink-0 place-items-center rounded-full text-[11px] leading-none font-bold ${renk}`}>
      {simge}
    </span>
  );
}

/** Klavye kısayolları penceresinde bir grup (başlık + etiket/tuş satırları). */
export function KisayolGrubu({ baslik, satirlar }: { baslik: string; satirlar: [string, ReactNode][] }) {
  return (
    <div>
      <p className="mb-1 text-xs font-semibold tracking-wide text-slate-400 uppercase">{baslik}</p>
      <ul className="divide-y divide-slate-100 rounded-xl ring-1 ring-slate-200">
        {satirlar.map(([etiket, tus]) => (
          <li key={etiket} className="flex items-center justify-between gap-3 px-3 py-2">
            <span className="text-slate-700">{etiket}</span>
            {tus}
          </li>
        ))}
      </ul>
    </div>
  );
}
