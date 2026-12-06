import { Yukleniyor } from '@/components/Yukleniyor';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useFirma } from '@/data/firma';

/**
 * Firma seçilmeden (ve kullanıcının o firmaya yetkisi doğrulanmadan) çalışma yılı ve uygulama açılmaz;
 * seçim ekranına yönlendirir, sonra kalınan sayfaya döner.
 */
export function RequireFirma() {
  const { firma, firmalar } = useFirma();
  const location = useLocation();
  if (firmalar === null) {
    return <Yukleniyor tamEkran metin="Firmalar yükleniyor…" />;
  }
  if (!firma) {
    const sonra = location.pathname + location.search;
    return <Navigate to={`/firma-sec${sonra !== '/' ? `?sonra=${encodeURIComponent(sonra)}` : ''}`} replace />;
  }
  return <Outlet />;
}
