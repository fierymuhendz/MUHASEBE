import { Navigate, createBrowserRouter } from 'react-router-dom';
import { AppLayout } from './layouts/AppLayout';
import { AuthLayout } from './layouts/AuthLayout';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PlaceholderPage } from './pages/PlaceholderPage';
import { ALL_NAV_ITEMS } from './navigation';
import { CariKartPage } from './pages/cari/CariKartPage';
import { CariListPage } from './pages/cari/CariListPage';
import { VadeTakipPage } from './pages/cari/VadeTakipPage';
import { KasaPage } from './pages/kasa/KasaPage';
import { BankaPage } from './pages/banka/BankaPage';
import { StokKartPage } from './pages/stok/StokKartPage';
import { StokPage } from './pages/stok/StokPage';
import { CekPage } from './pages/cek/CekPage';
import { FaturaDetayPage } from './pages/fatura/FaturaDetayPage';
import { FaturaListPage } from './pages/fatura/FaturaListPage';
import { RaporlarPage } from './pages/rapor/RaporlarPage';
import { HesapPage } from './pages/hesap/HesapPage';
import { KullanicilarPage } from './pages/hesap/KullanicilarPage';
import { RequireAuth } from './auth/RequireAuth';
import { RequireYil } from './auth/RequireYil';
import { RequireFirma } from './auth/RequireFirma';
import { FirmaSecPage } from './pages/FirmaSecPage';
import { YilSecPage } from './pages/YilSecPage';
import { SonSilinenlerPage } from './pages/silinen/SonSilinenlerPage';
import { AyarlarPage } from './pages/ayarlar/AyarlarPage';
import { ZirveAktarPage } from './pages/aktarim/ZirveAktarPage';

// Menüde olup henüz geliştirilmemiş sayfalar
// yer tutucu ile açılır. Her sayfa geliştirildikçe buradaki eşleme gerçek bileşenle değiştirilecek.
const GERCEK_SAYFALAR = new Set(['/', '/cari', '/kasa', '/banka', '/stok', '/cek', '/faturalar', '/raporlar', '/hesap', '/kullanicilar', '/son-silinenler', '/zirve-aktar', '/ayarlar']);
const placeholderRoutes = ALL_NAV_ITEMS.filter((item) => !GERCEK_SAYFALAR.has(item.path)).map((item) => ({
  path: item.path.slice(1),
  element: <PlaceholderPage item={item} />,
}));

/** GitHub Pages gibi alt yolda yayınlarda (ör. /MUHASEBE/) rotalar bu tabana göre çalışır. */
const basename = import.meta.env.BASE_URL.replace(/\/$/, '') || '/';

export const router = createBrowserRouter(
  [
    {
      element: <AuthLayout />,
      children: [{ path: '/giris', element: <LoginPage /> }],
    },
    // Aşağıdaki tüm sayfalar oturum gerektirir; oturum yoksa /giris'e yönlendirilir.
    {
      element: <RequireAuth />,
      children: [
        // Girişten sonra önce firma, sonra çalışma yılı seçilir; seçilmeden diğer sayfalar açılmaz.
        { path: '/firma-sec', element: <FirmaSecPage /> },
        {
          element: <RequireFirma />,
          children: [
            { path: '/yil-sec', element: <YilSecPage /> },
            {
              element: <RequireYil />,
              children: [
                // Ana ekran: yan menü yok, modüller ekranda büyük kartlar olarak sıralanır.
                { path: '/', element: <HomePage /> },
                // Modül sayfaları: modüller arası hızlı geçiş için yan menülü düzen.
                {
                  element: <AppLayout />,
                  children: [
                    { path: 'cari', element: <CariListPage /> },
                    { path: 'cari/vade-takibi', element: <VadeTakipPage /> },
                    { path: 'cari/:id', element: <CariKartPage /> },
                    { path: 'kasa', element: <KasaPage /> },
                    { path: 'banka', element: <BankaPage /> },
                    { path: 'stok', element: <StokPage /> },
                    { path: 'stok/:id', element: <StokKartPage /> },
                    { path: 'cek', element: <CekPage /> },
                    { path: 'faturalar', element: <FaturaListPage /> },
                    { path: 'faturalar/:id', element: <FaturaDetayPage /> },
                    { path: 'raporlar', element: <RaporlarPage /> },
                    { path: 'raporlar/:id', element: <Navigate to="/raporlar" replace /> },
                    { path: 'hesap', element: <HesapPage /> },
                    { path: 'son-silinenler', element: <SonSilinenlerPage /> },
                    { path: 'ayarlar', element: <AyarlarPage /> },
                    { element: <RequireAuth adminOnly />, children: [
                        { path: 'kullanicilar', element: <KullanicilarPage /> },
                        { path: 'zirve-aktar', element: <ZirveAktarPage /> },
                      ],
                    },
                    ...placeholderRoutes,
                    { path: '*', element: <NotFoundPage /> },
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
  ],
  { basename },
);
