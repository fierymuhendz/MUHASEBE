import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';

function Yukleniyor() {
  return (
    <div className="grid min-h-screen place-items-center text-sm text-slate-500">
      <span className="inline-flex items-center gap-2">
        <span className="size-4 animate-spin rounded-full border-2 border-slate-300 border-t-brand-600" />
        Oturum kontrol ediliyor…
      </span>
    </div>
  );
}

/** Oturum yoksa giriş ekranına yönlendirir; dönüşte kalınan sayfaya geri gelinir. */
export function RequireAuth({ adminOnly = false }: { adminOnly?: boolean }) {
  const { kullanici } = useAuth();
  const location = useLocation();
  if (kullanici === undefined) return <Yukleniyor />;
  if (!kullanici) {
    const sonra = location.pathname + location.search;
    return <Navigate to={`/giris${sonra !== '/' ? `?sonra=${encodeURIComponent(sonra)}` : ''}`} replace />;
  }
  if (adminOnly && kullanici.rol !== 'admin') return <Navigate to="/" replace />;
  return <Outlet />;
}
