import { Link } from 'react-router-dom';

/** Ayarlar altındaki sayfalarda (Hesabım, Kullanıcılar) başlığın üstündeki geri bağlantısı. */
export function AyarlaraDon() {
  return (
    <Link to="/ayarlar" className="mb-2 inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-brand-700">
      <span aria-hidden>←</span> Ayarlar
    </Link>
  );
}
