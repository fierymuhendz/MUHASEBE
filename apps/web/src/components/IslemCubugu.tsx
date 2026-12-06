import type { ReactNode } from 'react';

/* Tek satırlık kompakt işlem çubuğu: gruplar ince dikey ayraçla ayrılır, dar ekranda yatay kaydırılır. */
export type CubukYon = 'giris' | 'cikis' | 'transfer';
export interface CubukOge {
  key: string;
  etiket: string;
  yon?: CubukYon;
  title?: string;
  kisayol?: string;
  onClick: () => void;
}
export interface CubukGrup {
  etiket?: string;
  ogeler: CubukOge[];
}
const CUBUK_ISARET: Record<CubukYon, { glif: string; sinif: string }> = {
  giris: { glif: '+', sinif: 'bg-emerald-100 text-emerald-700' },
  cikis: { glif: '−', sinif: 'bg-rose-100 text-rose-700' },
  transfer: { glif: '⇄', sinif: 'bg-violet-100 text-violet-700' },
};

export function IslemCubugu({ ariaLabel, gruplar, sonuc }: { ariaLabel: string; gruplar: CubukGrup[]; sonuc?: ReactNode }) {
  return (
    <div
      role="toolbar"
      aria-label={ariaLabel}
      className="-mx-4 mt-4 flex items-center gap-1.5 overflow-x-auto px-4 pb-1 [mask-image:linear-gradient(to_right,black_85%,transparent)] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:[mask-image:none]"
    >
      {gruplar.map((g, i) => (
        <div key={i} className="flex shrink-0 items-center gap-1.5">
          {i > 0 && <span aria-hidden className="mr-1.5 h-5 w-px bg-slate-200" />}
          {g.etiket && <span className="text-xs font-medium text-slate-400">{g.etiket}</span>}
          {g.ogeler.map((o) => (
            <button
              key={o.key}
              type="button"
              onClick={o.onClick}
              title={o.title}
              aria-keyshortcuts={o.kisayol}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-white px-2.5 text-xs font-medium whitespace-nowrap text-slate-700 shadow-sm ring-1 ring-slate-200 transition outline-none ring-inset hover:bg-slate-50 hover:text-brand-700 focus-visible:ring-2 focus-visible:ring-brand-500/40"
            >
              {o.yon && (
                <span aria-hidden className={`grid size-4 place-items-center rounded-full text-xs leading-none font-bold ${CUBUK_ISARET[o.yon].sinif}`}>
                  {CUBUK_ISARET[o.yon].glif}
                </span>
              )}
              {o.etiket}
            </button>
          ))}
        </div>
      ))}
      {sonuc}
    </div>
  );
}
