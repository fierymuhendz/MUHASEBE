import { Link, useLocation } from 'react-router-dom';
import { useCalismaYili } from '@/data/cariStore';
import { CalendarIcon } from '@/components/icons';

/** Üst çubukta firma + seçili çalışma yılı; tıklanınca yıl seçimine gider. */
export function CalismaYiliRozeti({ className = '', kisa = false }: { className?: string; kisa?: boolean }) {
  const { yil } = useCalismaYili();
  const location = useLocation();
  const sonra = location.pathname + location.search;
  return (
    <div className={`flex items-center gap-2 text-sm text-slate-500 ${className}`}>
      {!kisa && <span className="font-medium text-slate-700">Demo Firma A.Ş.</span>}
      <Link
        to={`/yil-sec${sonra !== '/' ? `?sonra=${encodeURIComponent(sonra)}` : ''}`}
        title="Çalışma yılını değiştir"
        className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-xs hover:border-brand-300 hover:text-brand-700"
      >
        <CalendarIcon className="size-3.5" />
        {yil ?? '—'} {!kisa && <span className="font-normal text-slate-400">çalışma yılı</span>}
      </Link>
    </div>
  );
}
