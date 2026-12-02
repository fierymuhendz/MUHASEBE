import { Outlet } from 'react-router-dom';

export function AuthLayout() {
  return (
    <div className="grid min-h-full place-items-center bg-slate-100 p-4">
      <Outlet />
    </div>
  );
}
