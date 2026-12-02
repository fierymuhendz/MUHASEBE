import { createBrowserRouter } from 'react-router-dom';
import { AppLayout } from './layouts/AppLayout';
import { AuthLayout } from './layouts/AuthLayout';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PlaceholderPage } from './pages/PlaceholderPage';
import { ALL_NAV_ITEMS } from './navigation';

// Henüz geliştirilmemiş sayfalar (Cari, Kasa, Banka, Çek, Fatura, Raporlar ve diğerleri)
// yer tutucu ile açılır. Her sayfa geliştirildikçe buradaki eşleme gerçek bileşenle değiştirilecek.
const placeholderRoutes = ALL_NAV_ITEMS.filter((item) => item.path !== '/').map((item) => ({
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
    children: [...placeholderRoutes, { path: '*', element: <NotFoundPage /> }],
  },
]);
