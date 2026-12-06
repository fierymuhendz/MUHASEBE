import type { ComponentType, ReactNode } from 'react';
import { kisayolMetni, type Kisayol } from '@/lib/kisayol';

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

/** Kasa / banka / cari kartındaki tek satırlık "Yeni işlem" araç çubuğu: gruplar ince ayraçla ayrılır, kısayollar ipucunda. */
export function YeniIslemPaneli<T extends string>({
  kimlik,
  aciklama,
  gruplar,
  onSec,
  onYardim,
}: {
  kimlik: string;
  aciklama: string;
  gruplar: IslemGrubu<T>[];
  onSec: (id: T) => void;
  onYardim: () => void;
  /** Eski çağrılarla uyum için; araç çubuğunda kullanılmaz. */
  baslikSagi?: ReactNode;
  izgara?: string;
}) {
  return (
    <section aria-label={`Yeni işlem: ${aciklama}`} id={kimlik} className="mt-3 flex items-center gap-1 rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-sm">
      <span className="hidden shrink-0 pr-1 pl-2 text-xs font-semibold text-slate-500 sm:inline">Yeni işlem</span>
      <div className="kaydir-ipucu flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto sm:flex-wrap sm:overflow-visible">
        {gruplar.map((g, gi) => (
          <div key={g.baslik} role="group" aria-label={g.baslik} className="flex shrink-0 items-center gap-0.5">
            {gi > 0 && <span aria-hidden className="mx-1.5 h-5 w-px shrink-0 bg-slate-200" />}
            {g.ogeler.map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => onSec(o.id)}
                title={`${g.baslik}: ${o.etiket}${o.ipucu ? ` · ${o.ipucu}` : ''} (${kisayolMetni(o.kisayol)})`}
                aria-keyshortcuts={kisayolMetni(o.kisayol)}
                className="group inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2 text-sm whitespace-nowrap text-slate-700 transition outline-none hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-brand-500/40"
              >
                {o.isaret}
                {o.etiket}
              </button>
            ))}
          </div>
        ))}
      </div>
      <button
        type="button"
        onClick={onYardim}
        className="hidden h-8 shrink-0 items-center rounded-lg px-2.5 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 pointer-fine:inline-flex"
      >
        Kısayollar
      </button>
    </section>
  );
}
