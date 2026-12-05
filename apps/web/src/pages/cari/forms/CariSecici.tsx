import { useMemo, useState } from 'react';
import { type CariTur } from '@muhasebe/shared';
import { gorunenTurler, useCariTurleri } from '@/data/cariTurleri';
import { CheckIcon, SearchIcon } from '@/components/icons';
import { inputClass } from '@/components/form';
import { useCariStore } from '@/data/cariStore';
import { Bakiye, CariAvatar, cariAdi, trCompare, trLower } from '../cariUi';

interface Props {
  /** Listeden çıkarılacak kart (işlemi başlatan kart). */
  haricId?: string;
  seciliId: string | null;
  onSelect: (id: string) => void;
  autoFocus?: boolean;
}

/** Aranabilir cari kart seçici (ad, soyad veya kod ile). */
export function CariSecici({ haricId, seciliId, onSelect, autoFocus }: Props) {
  const store = useCariStore();
  const cariTurleri = useCariTurleri();
  const turSecenekleri = useMemo(() => gorunenTurler(cariTurleri.hepsi, new Set(store.cariler.map((c) => c.tur))), [cariTurleri.hepsi, store.cariler]);
  const [q, setQ] = useState('');
  const [tur, setTur] = useState<CariTur | 'hepsi'>('hepsi');

  const bakiyeler = useMemo(() => {
    const m = new Map<string, number>();
    for (const h of store.hareketler) m.set(h.cariId, (m.get(h.cariId) ?? 0) + h.borc - h.alacak);
    return m;
  }, [store.hareketler]);

  const liste = useMemo(() => {
    const s = trLower(q.trim());
    return store.cariler
      .filter((c) => c.id !== haricId && (tur === 'hepsi' || c.tur === tur))
      .filter((c) => !s || trLower(`${c.ad} ${c.soyad ?? ''} ${c.kod}`).includes(s))
      .sort((a, b) => trCompare(cariAdi(a), cariAdi(b)));
  }, [store.cariler, q, tur, haricId]);

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200">
      <div className="space-y-2 border-b border-slate-100 bg-slate-50/60 p-3">
        <label className="relative block">
          <span className="sr-only">Karşı cari ara</span>
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            autoFocus={autoFocus}
            className={`${inputClass} pl-9`}
            placeholder="Ad, soyad veya kod ile ara…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <div className="-mx-3 flex gap-1 overflow-x-auto px-3">
          {['hepsi', ...turSecenekleri.map((x) => x.kod)].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTur(t)}
              aria-pressed={tur === t}
              className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${tur === t ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100'}`}
            >
              {t === 'hepsi' ? 'Tümü' : cariTurleri.etiket(t)}
            </button>
          ))}
        </div>
      </div>
      <ul className="max-h-64 divide-y divide-slate-100 overflow-y-auto" role="listbox" aria-label="Cari kartlar">
        {liste.length === 0 && <li className="px-4 py-8 text-center text-sm text-slate-500">Kart bulunamadı</li>}
        {liste.map((c) => {
          const secili = c.id === seciliId;
          return (
            <li key={c.id} role="option" aria-selected={secili}>
              <button
                type="button"
                onClick={() => onSelect(c.id)}
                className={`flex w-full items-center gap-3 px-3 py-2.5 text-left transition ${secili ? 'bg-brand-50' : 'hover:bg-slate-50'}`}
              >
                <CariAvatar cari={c} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-slate-900">{cariAdi(c)}</span>
                  <span className="block text-xs text-slate-500">
                    <span className="font-mono">{c.kod}</span> · {cariTurleri.etiket(c.tur)}
                  </span>
                </span>
                <Bakiye kurus={bakiyeler.get(c.id) ?? 0} className="hidden text-xs sm:inline" />
                <span className={`grid size-5 shrink-0 place-items-center rounded-full ${secili ? 'bg-brand-600 text-white' : 'ring-1 ring-slate-300'}`}>
                  {secili && <CheckIcon className="size-3.5" />}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
