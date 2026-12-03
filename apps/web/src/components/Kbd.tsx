import type { ReactNode } from 'react';
import type { Kisayol } from '@/lib/kisayol';
import { kisayolTuslari } from '@/lib/kisayol';

/** Klavye tuşu rozeti. `kisayol` verilirse tuşları (Shift + harf) sırayla çizer. */
export function Kbd({ kisayol, children, className = '' }: { kisayol?: Kisayol; children?: ReactNode; className?: string }) {
  const tuslar = kisayol ? kisayolTuslari(kisayol) : [children];
  return (
    <span className={`inline-flex items-center gap-0.5 ${className}`}>
      {tuslar.map((t, i) => (
        <kbd
          key={i}
          className="inline-grid h-5 min-w-5 place-items-center rounded-md border border-slate-200 bg-white px-1 font-sans text-[10px] leading-none font-semibold text-slate-500 shadow-[0_1px_0_0] shadow-slate-200"
        >
          {t === 'Shift' ? '⇧' : t}
        </kbd>
      ))}
    </span>
  );
}
