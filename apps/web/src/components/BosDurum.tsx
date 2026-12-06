import type { ReactNode } from 'react';
import { SearchIcon } from '@/components/icons';

/**
 * Listelerin ortak boş durumu: simge, başlık, isteğe bağlı açıklama ve eylem (ör. "Filtreleri temizle").
 * `ton="olumlu"`: boş olmak iyi haberse (ör. vadesi gelen fatura yok) yeşil tik.
 */
export function BosDurum({
  baslik,
  aciklama,
  simge,
  eylem,
  ton = 'notr',
  className = '',
}: {
  baslik: ReactNode;
  aciklama?: ReactNode;
  simge?: ReactNode;
  eylem?: ReactNode;
  ton?: 'notr' | 'olumlu';
  className?: string;
}) {
  return (
    <div className={`grid place-items-center gap-2 px-6 py-12 text-center ${className}`}>
      <span className={`grid size-12 place-items-center rounded-2xl ${ton === 'olumlu' ? 'bg-emerald-50 text-emerald-500' : 'bg-slate-100 text-slate-400'}`}>
        {simge ?? <SearchIcon className="size-6" />}
      </span>
      <p className="font-medium text-slate-700">{baslik}</p>
      {aciklama && <p className="max-w-md text-sm text-slate-500">{aciklama}</p>}
      {eylem}
    </div>
  );
}
