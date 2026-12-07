/** Hareket listelerinde (kasa, banka, cari kartı) ortak süzgeç yardımcıları. */

/** Türden bağımsız yön süzgeçleri; diğer süzgeçler tür listesiyle eşleşir. */
export type YonSuzgeci = 'hepsi' | 'giris' | 'cikis';

/** Hareketin `f` süzgecine uyup uymadığı. `turler` = süzgeç -> işlem türleri. */
export function hareketFiltreUygun<F extends string, T extends string>(
  islemTuru: T,
  yon: 'giris' | 'cikis' | undefined,
  f: F | YonSuzgeci,
  turler: Record<string, readonly T[]>,
): boolean {
  if (f === 'hepsi') return true;
  if (f === 'giris' || f === 'cikis') return yon === f;
  return turler[f]?.includes(islemTuru) ?? false;
}

/** Süzgeç çipleri (yatay kaydırılabilir). */
export function FiltreCipleri<F extends string>({ secenekler, deger, onDegis, className = '' }: { secenekler: readonly (readonly [F, string])[]; deger: F; onDegis: (f: F) => void; className?: string }) {
  return (
    <div className={`flex gap-1.5 overflow-x-auto kaydir-ipucu ${className}`}>
      {secenekler.map(([k, l]) => (
        <button
          key={k}
          type="button"
          onClick={() => onDegis(k)}
          aria-pressed={deger === k}
          className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium ${deger === k ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
        >
          {l}
        </button>
      ))}
    </div>
  );
}
