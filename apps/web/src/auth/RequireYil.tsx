import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useCalismaYili } from '@/data/cariStore';
import { VadeHatirlatici } from '@/components/pwa/VadeHatirlatici';
import { YeniSurumUyarisi } from '@/components/pwa/MobilUygulama';

/** Çalışma yılı seçilmeden uygulama açılmaz; seçim ekranına yönlendirir, sonra kalınan sayfaya döner. */
export function RequireYil() {
  const { yil } = useCalismaYili();
  const location = useLocation();
  if (!yil) {
    const sonra = location.pathname + location.search;
    return <Navigate to={`/yil-sec${sonra !== '/' ? `?sonra=${encodeURIComponent(sonra)}` : ''}`} replace />;
  }
  return (
    <>
      {/* Günlük vade bildirimi ve simge rozeti (bildirimler açıksa). */}
      <VadeHatirlatici />
      <YeniSurumUyarisi />
      <Outlet />
    </>
  );
}
