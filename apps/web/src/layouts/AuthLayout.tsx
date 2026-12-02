import { Outlet } from 'react-router-dom';

// Giriş ekranı kendi tam ekran düzenini çizer; bu katman yalnızca kapsayıcıdır.
export function AuthLayout() {
  return (
    <div className="min-h-full bg-white">
      <Outlet />
    </div>
  );
}
