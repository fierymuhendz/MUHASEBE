import { Link, useLocation } from 'react-router-dom';
import { firmaBul } from '@muhasebe/shared';
import { useCalismaYili } from '@/data/cariStore';
import { useFirma } from '@/data/firma';
import { BuildingIcon, CalendarIcon } from '@/components/icons';

const rozet =
  'inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-xs hover:border-brand-300 hover:text-brand-700';

/** Üst çubukta seçili firma ve çalışma yılı; tıklanınca ilgili seçim ekranına gider. */
/** `kisa`: dar üst çubuk için yalnızca firma kısa adı ve yıl. */
export function CalismaYiliRozeti({ className = '', kisa = false }: { className?: string; kisa?: boolean }) {
  const { yil } = useCalismaYili();
  const { firma } = useFirma();
  const location = useLocation();
  const sonra = location.pathname + location.search;
  const donus = sonra !== '/' ? `?sonra=${encodeURIComponent(sonra)}` : '';
  const f = firmaBul(firma);
  if (kisa) {
    // Dar üst çubuk: firma ve yıl tek hapta, sayfa başlığına yer kalsın.
    return (
      <div className={`flex h-11 min-w-0 items-center rounded-full border border-slate-200 bg-white text-xs font-semibold text-slate-700 shadow-xs ${className}`}>
        <Link to={`/firma-sec${donus}`} aria-label={`Firma: ${f?.ad ?? '—'} (değiştir)`} className="flex h-full min-w-0 items-center rounded-l-full pr-2 pl-3 active:bg-slate-100">
          <span className="max-w-[5.5rem] truncate">{f?.kisaAd ?? '—'}</span>
        </Link>
        <span aria-hidden className="h-4 w-px bg-slate-200" />
        <Link to={`/yil-sec${donus}`} aria-label={`Çalışma yılı: ${yil ?? '—'} (değiştir)`} className="flex h-full items-center rounded-r-full pr-3 pl-2 tabular-nums active:bg-slate-100">
          {yil ?? '—'}
        </Link>
      </div>
    );
  }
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
