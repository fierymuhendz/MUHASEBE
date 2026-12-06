import { useEffect, useState } from 'react';

const ADIM = 200;

/**
 * Büyük listelerde kademeli gösterim: ilk 200 satır, "Daha fazla göster" ile 200 daha.
 * `anahtar` (süzgeç/arama gibi) değişince başa döner. Toplamlar çağıran tarafta tüm satırlar üzerinden hesaplanmalıdır.
 */
export function useKademeli<T>(liste: readonly T[], anahtar: string = '', adim = ADIM) {
  const [sinir, setSinir] = useState(adim);
  useEffect(() => setSinir(adim), [anahtar, adim]);
  return {
    parca: liste.length > sinir ? liste.slice(0, sinir) : liste,
    kalan: Math.max(0, liste.length - sinir),
    dahaFazla: () => setSinir((s) => s + adim),
  };
}

/** Listenin altındaki "Daha fazla göster" düğmesi (kalan yoksa görünmez). */
export function DahaFazlaGoster({ kalan, onClick, adim = ADIM }: { kalan: number; onClick: () => void; adim?: number }) {
  if (kalan <= 0) return null;
  return (
    <div className="border-t border-slate-100 px-4 py-3 text-center">
      <button type="button" onClick={onClick} className="rounded-lg px-4 py-2 text-sm font-medium text-brand-700 ring-1 ring-brand-200 ring-inset hover:bg-brand-50">
        Daha fazla göster ({Math.min(adim, kalan)} / {kalan} kalan)
      </button>
    </div>
  );
}
