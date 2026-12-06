import { Suspense, lazy, type ComponentType } from 'react';
import { Navigate, createBrowserRouter } from 'react-router-dom';
import { AppLayout } from './layouts/AppLayout';
import { AuthLayout } from './layouts/AuthLayout';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PlaceholderPage } from './pages/PlaceholderPage';
import { ALL_NAV_ITEMS } from './navigation';
import { RequireAuth } from './auth/RequireAuth';
import { RequireYil } from './auth/RequireYil';
import { RequireFirma } from './auth/RequireFirma';
import { FirmaSecPage } from './pages/FirmaSecPage';
import { YilSecPage } from './pages/YilSecPage';

// Sayfalar ihtiyaç anında yüklenir; ilk açılış paketi küçük kalır.
const LCariKartPage = lazy(() => import('./pages/cari/CariKartPage').then((m) => ({ default: m.CariKartPage })));
const LCariListPage = lazy(() => import('./pages/cari/CariListPage').then((m) => ({ default: m.CariListPage })));
const LVadeTakipPage = lazy(() => import('./pages/cari/VadeTakipPage').then((m) => ({ default: m.VadeTakipPage })));
const LKasaPage = lazy(() => import('./pages/kasa/KasaPage').then((m) => ({ default: m.KasaPage })));
const LBankaPage = lazy(() => import('./pages/banka/BankaPage').then((m) => ({ default: m.BankaPage })));
const LStokKartPage = lazy(() => import('./pages/stok/StokKartPage').then((m) => ({ default: m.StokKartPage })));
const LStokPage = lazy(() => import('./pages/stok/StokPage').then((m) => ({ default: m.StokPage })));
const LCekPage = lazy(() => import('./pages/cek/CekPage').then((m) => ({ default: m.CekPage })));
const LFaturaDetayPage = lazy(() => import('./pages/fatura/FaturaDetayPage').then((m) => ({ default: m.FaturaDetayPage })));
const LFaturaListPage = lazy(() => import('./pages/fatura/FaturaListPage').then((m) => ({ default: m.FaturaListPage })));
const LRaporlarPage = lazy(() => import('./pages/rapor/RaporlarPage').then((m) => ({ default: m.RaporlarPage })));
const LHesapPage = lazy(() => import('./pages/hesap/HesapPage').then((m) => ({ default: m.HesapPage })));
const LKullanicilarPage = lazy(() => import('./pages/hesap/KullanicilarPage').then((m) => ({ default: m.KullanicilarPage })));
const LSonSilinenlerPage = lazy(() => import('./pages/silinen/SonSilinenlerPage').then((m) => ({ default: m.SonSilinenlerPage })));
const LAyarlarPage = lazy(() => import('./pages/ayarlar/AyarlarPage').then((m) => ({ default: m.AyarlarPage })));
const LZirveAktarPage = lazy(() => import('./pages/aktarim/ZirveAktarPage').then((m) => ({ default: m.ZirveAktarPage })));

function sayfa(Bilesen: ComponentType) {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500" role="status">Yükleniyor…</div>}>
      <Bilesen />
    </Suspense>
  );
}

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
                    { path: 'cari', element: sayfa(LCariListPage) },
                    { path: 'cari/vade-takibi', element: sayfa(LVadeTakipPage) },
                    { path: 'cari/:id', element: sayfa(LCariKartPage) },
                    { path: 'kasa', element: sayfa(LKasaPage) },
                    { path: 'banka', element: sayfa(LBankaPage) },
                    { path: 'stok', element: sayfa(LStokPage) },
                    { path: 'stok/:id', element: sayfa(LStokKartPage) },
                    { path: 'cek', element: sayfa(LCekPage) },
                    { path: 'faturalar', element: sayfa(LFaturaListPage) },
                    { path: 'faturalar/:id', element: sayfa(LFaturaDetayPage) },
                    { path: 'raporlar', element: sayfa(LRaporlarPage) },
                    { path: 'raporlar/:id', element: <Navigate to="/raporlar" replace /> },
                    { path: 'hesap', element: sayfa(LHesapPage) },
                    { path: 'son-silinenler', element: sayfa(LSonSilinenlerPage) },
                    { path: 'ayarlar', element: sayfa(LAyarlarPage) },
                    { element: <RequireAuth adminOnly />, children: [
                        { path: 'kullanicilar', element: sayfa(LKullanicilarPage) },
                        { path: 'zirve-aktar', element: sayfa(LZirveAktarPage) },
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
