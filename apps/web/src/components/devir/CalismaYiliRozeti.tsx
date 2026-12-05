import { Link, useLocation } from 'react-router-dom';
import { firmaBul } from '@muhasebe/shared';
import { useCalismaYili } from '@/data/cariStore';
import { useFirma } from '@/data/firma';
import { BuildingIcon, CalendarIcon } from '@/components/icons';

const rozet =
  'inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-xs hover:border-brand-300 hover:text-brand-700';

/** Üst çubukta seçili firma ve çalışma yılı; tıklanınca ilgili seçim ekranına gider. */
export function CalismaYiliRozeti({ className = '' }: { className?: string }) {
  const { yil } = useCalismaYili();
  const { firma } = useFirma();
  const location = useLocation();
  const sonra = location.pathname + location.search;
  const donus = sonra !== '/' ? `?sonra=${encodeURIComponent(sonra)}` : '';
  const f = firmaBul(firma);
  return (
    <div className={`flex min-w-0 items-center gap-2 text-sm text-slate-500 ${className}`}>
      <Link to={`/firma-sec${donus}`} title="Firmayı değiştir" className={`${rozet} min-w-0`}>
        <BuildingIcon className="size-3.5 shrink-0" />
        <span className="truncate sm:hidden">{f?.kisaAd ?? '—'}</span>
        <span className="hidden truncate sm:inline">{f?.ad ?? '—'}</span>
      </Link>
      <Link to={`/yil-sec${donus}`} title="Çalışma yılını değiştir" className={rozet}>
        <CalendarIcon className="size-3.5" />
        {yil ?? '—'} <span className="hidden font-normal text-slate-400 sm:inline">çalışma yılı</span>
      </Link>
    </div>
  );
}
