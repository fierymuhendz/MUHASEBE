import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useCalismaYili } from '@/data/cariStore';
import { VadeHatirlatici } from '@/components/pwa/VadeHatirlatici';
import { YeniSurumUyarisi } from '@/components/pwa/MobilUygulama';
import { YilYuklemeKapisi } from '@/components/bulut/BulutParcalari';

/** Çalışma yılı seçilmeden uygulama açılmaz; seçim ekranına yönlendirir, sonra kalınan sayfaya döner. */
export function RequireYil() {
  const { yil, yilYuklu, yilHatasi, yilSec } = useCalismaYili();
  const location = useLocation();
  if (!yil) {
    const sonra = location.pathname + location.search;
    return <Navigate to={`/yil-sec${sonra !== '/' ? `?sonra=${encodeURIComponent(sonra)}` : ''}`} replace />;
  }
  return (
    // Bulutta yalnızca seçili yılın verisi yüklenir; gelene kadar sayfalar boş veriyle açılmaz.
    <YilYuklemeKapisi yil={yil} yuklu={yilYuklu(yil)} hata={yilHatasi} onYilSec={() => void yilSec(null)}>
      {/* Günlük vade bildirimi ve simge rozeti (bildirimler açıksa). */}
      <VadeHatirlatici />
      <YeniSurumUyarisi />
      <Outlet />
    </YilYuklemeKapisi>
  );
}
