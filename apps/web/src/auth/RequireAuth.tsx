import { Yukleniyor } from '@/components/Yukleniyor';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';

/** Oturum yoksa giriş ekranına yönlendirir; dönüşte kalınan sayfaya geri gelinir. */
export function RequireAuth({ adminOnly = false }: { adminOnly?: boolean }) {
  const { kullanici } = useAuth();
  const location = useLocation();
  if (kullanici === undefined) return <Yukleniyor tamEkran metin="Oturum kontrol ediliyor…" />;
  if (!kullanici) {
    const sonra = location.pathname + location.search;
    return <Navigate to={`/giris${sonra !== '/' ? `?sonra=${encodeURIComponent(sonra)}` : ''}`} replace />;
  }
  if (adminOnly && kullanici.rol !== 'admin') return <Navigate to="/" replace />;
  return <Outlet />;
}
