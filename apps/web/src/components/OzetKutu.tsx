import type { ReactNode } from 'react';

/**
 * Sayfa üstündeki özet kartı (etiket + tutar). Telefonda iki sütunda dar kalır: etiket ve değer kesilmez, gerekirse
 * alt satıra iner (B/A rozeti tutarın yanına sığmazsa altına geçer).
 */
export function OzetKutu({ icon, tone, label, value, hint }: { icon: ReactNode; tone: string; label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 shadow-sm">
      <span className={`hidden size-9 shrink-0 place-items-center rounded-xl sm:grid ${tone}`}>{icon}</span>
      <div className="min-w-0">
        <p className="text-xs leading-tight font-medium text-slate-500">{label}</p>
        <p className="mt-0.5 text-base leading-snug font-semibold [overflow-wrap:anywhere] text-slate-900 tabular-nums">{value}</p>
        {hint && <p className="text-xs text-slate-400">{hint}</p>}
      </div>
    </div>
  );
}
