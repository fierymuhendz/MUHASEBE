import { createBrowserRouter } from 'react-router-dom';
import { AppLayout } from './layouts/AppLayout';
import { AuthLayout } from './layouts/AuthLayout';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PlaceholderPage } from './pages/PlaceholderPage';
import { ALL_NAV_ITEMS } from './navigation';
import { CariKartPage } from './pages/cari/CariKartPage';
import { CariListPage } from './pages/cari/CariListPage';
import { KasaPage } from './pages/kasa/KasaPage';
import { BankaPage } from './pages/banka/BankaPage';
import { StokKartPage } from './pages/stok/StokKartPage';
import { StokPage } from './pages/stok/StokPage';
import { CekPage } from './pages/cek/CekPage';
import { FaturaDetayPage } from './pages/fatura/FaturaDetayPage';
import { FaturaListPage } from './pages/fatura/FaturaListPage';
import { RaporlarPage } from './pages/rapor/RaporlarPage';
import { RaporPage } from './pages/rapor/RaporPage';

// Henüz geliştirilmemiş sayfalar (Hesap planı, yevmiye, ayarlar)
// yer tutucu ile açılır. Her sayfa geliştirildikçe buradaki eşleme gerçek bileşenle değiştirilecek.
const GERCEK_SAYFALAR = new Set(['/', '/cari', '/kasa', '/banka', '/stok', '/cek', '/faturalar', '/raporlar']);
const placeholderRoutes = ALL_NAV_ITEMS.filter((item) => !GERCEK_SAYFALAR.has(item.path)).map((item) => ({
  path: item.path.slice(1),
  element: <PlaceholderPage item={item} />,
}));

export const router = createBrowserRouter([
  {
    element: <AuthLayout />,
    children: [{ path: '/giris', element: <LoginPage /> }],
  },
  // Ana ekran: yan menü yok, modüller ekranda büyük kartlar olarak sıralanır.
  { path: '/', element: <HomePage /> },
  // Modül sayfaları: modüller arası hızlı geçiş için yan menülü düzen.
  {
    element: <AppLayout />,
    children: [
      { path: 'cari', element: <CariListPage /> },
      { path: 'cari/:id', element: <CariKartPage /> },
      { path: 'kasa', element: <KasaPage /> },
      { path: 'banka', element: <BankaPage /> },
      { path: 'stok', element: <StokPage /> },
      { path: 'stok/:id', element: <StokKartPage /> },
      { path: 'cek', element: <CekPage /> },
      { path: 'faturalar', element: <FaturaListPage /> },
      { path: 'faturalar/:id', element: <FaturaDetayPage /> },
      { path: 'raporlar', element: <RaporlarPage /> },
      { path: 'raporlar/:id', element: <RaporPage /> },
      ...placeholderRoutes,
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
