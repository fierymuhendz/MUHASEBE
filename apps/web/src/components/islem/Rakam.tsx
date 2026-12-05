import type { ReactNode } from 'react';

/** Özet kartlarındaki küçük etiket + değer çifti (kasa, banka, cari kartı). */
export function Rakam({ label, value, vurgulu, className = '' }: { label: string; value: ReactNode; vurgulu?: boolean; className?: string }) {
  return (
    <div className={`min-w-0 ${className}`}>
      <p className="truncate text-[11px] font-medium text-slate-500">{label}</p>
      <p className={`truncate font-semibold tabular-nums ${vurgulu ? 'text-base sm:text-lg' : 'text-sm text-slate-900 sm:text-base'}`}>{value}</p>
    </div>
  );
}
