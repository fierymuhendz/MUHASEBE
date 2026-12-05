import type { ComponentType, ReactNode } from 'react';
import { Kbd } from '@/components/Kbd';
import { kisayolMetni, type Kisayol } from '@/lib/kisayol';
import { KISAYOL } from '@/lib/kisayolHaritasi';

export interface IslemOgesi<T extends string> {
  id: T;
  etiket: string;
  kisayol: Kisayol;
  /** Düğme ipucuna eklenen kısa açıklama (ör. "Kasaya giriş"). */
  ipucu?: string;
  /** Satırın başındaki işaret (yön işareti ya da renk noktası). */
  isaret: ReactNode;
}

export interface IslemGrubu<T extends string> {
  baslik: string;
  aciklama: string;
  icon: ComponentType<{ className?: string }>;
  tone: string;
  /** Tam satır kaplar (cari kartındaki Faturalar). */
  genis?: boolean;
  /** Gruba eklenen ek sınıf (ör. son grubu iki sütun yapmak). */
  sinif?: string;
  ogeler: IslemOgesi<T>[];
}

/** Kasa / banka / cari kartındaki "Yeni işlem" paneli: gruplar, işlem düğmeleri ve kısayol rozetleri. */
export function YeniIslemPaneli<T extends string>({
  kimlik,
  aciklama,
  gruplar,
  onSec,
  onYardim,
  baslikSagi,
  izgara = 'sm:grid-cols-2 lg:grid-cols-4',
}: {
  kimlik: string;
  aciklama: string;
  gruplar: IslemGrubu<T>[];
  onSec: (id: T) => void;
  onYardim: () => void;
  /** Başlığın sağındaki açıklama (ör. yön göstergeleri). */
  baslikSagi?: ReactNode;
  /** Grupların ızgara sınıfları. */
  izgara?: string;
}) {
  return (
    <section aria-labelledby={kimlik} className="mt-5 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
        <div className="min-w-0">
          <h2 id={kimlik} className="text-sm font-semibold text-slate-900">
            Yeni işlem
          </h2>
          <p className="text-xs text-slate-500">{aciklama}</p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          {baslikSagi}
          <button
            type="button"
            onClick={onYardim}
            className="hidden items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 ring-1 ring-slate-200 transition ring-inset hover:bg-slate-50 hover:text-slate-800 pointer-fine:inline-flex"
          >
            Klavye kısayolları
            <Kbd kisayol={KISAYOL.yardim} />
          </button>
        </div>
      </div>
      <div className={`grid gap-px bg-slate-100 ${izgara}`}>
        {gruplar.map((g) => (
          <div key={g.baslik} className={`bg-white p-3 sm:p-4 ${g.genis ? 'sm:col-span-2 lg:col-span-4' : ''} ${g.sinif ?? ''}`}>
            <div className="mb-2.5 flex items-center gap-2.5 px-1">
              <span className={`grid size-8 shrink-0 place-items-center rounded-lg bg-gradient-to-br text-white shadow-sm ${g.tone}`}>
                <g.icon className="size-4" />
              </span>
              <div className="min-w-0">
                <h3 className="text-sm leading-tight font-semibold text-slate-900">{g.baslik}</h3>
                <p className="truncate text-xs text-slate-500">{g.aciklama}</p>
              </div>
            </div>
            <ul className={`grid grid-cols-2 gap-x-2 gap-y-0.5 ${g.genis ? 'lg:grid-cols-4' : 'sm:grid-cols-1'}`}>
              {g.ogeler.map((o) => (
                <li key={o.id} className={g.ogeler.length === 1 ? 'col-span-2 sm:col-span-1' : ''}>
                  <button
                    type="button"
                    onClick={() => onSec(o.id)}
                    title={`${o.etiket}${o.ipucu ? ` · ${o.ipucu}` : ''} (${kisayolMetni(o.kisayol)})`}
                    aria-keyshortcuts={kisayolMetni(o.kisayol)}
                    className="group flex h-9 w-full items-center gap-2.5 rounded-lg px-2 text-left text-sm text-slate-700 transition outline-none hover:bg-slate-50 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-brand-500/40"
                  >
                    {o.isaret}
                    <span className="min-w-0 flex-1 truncate">{o.etiket}</span>
                    <Kbd kisayol={o.kisayol} className="hidden opacity-70 group-hover:opacity-100 pointer-fine:inline-flex" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
