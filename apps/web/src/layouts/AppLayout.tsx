import { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { NAVIGATION } from '@/navigation';
import { ApiStatus } from '@/components/ApiStatus';
import { Brand } from '@/components/Brand';
import { useAuth } from '@/auth/AuthContext';
import { GeciciSifreKapisi, KullaniciMenu, SaltOkunurUyarisi, SifreUyarisi } from '@/auth/OturumParcalari';
import { BulutDurumu, BulutUyarilari } from '@/components/bulut/BulutParcalari';
import { BULUT_MODU } from '@/lib/supabase';
import { CalismaYiliRozeti } from '@/components/devir/CalismaYiliRozeti';
import { SilmeProvider } from '@/components/silme/SilmeProvider';

export function AppLayout() {
  const [open, setOpen] = useState(false);
  const { kullanici } = useAuth();
  const yonetici = kullanici?.rol === 'admin';
  const { pathname } = useLocation();

  return (
    <SilmeProvider>
      <div className="flex h-full">
        {/* Mobilde menü arkaplanı */}
        {open && <div className="fixed inset-0 z-20 bg-slate-900/40 lg:hidden" onClick={() => setOpen(false)} />}

        <aside
          className={`fixed inset-y-0 left-0 z-30 w-64 transform print:hidden border-r border-slate-200 bg-white transition-transform lg:static lg:translate-x-0 ${
            open ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div className="flex h-16 items-center border-b border-slate-200 px-5">
            <Brand />
          </div>
          <nav className="h-[calc(100%-4rem)] overflow-y-auto p-3">
            {NAVIGATION.map((group) => (
              <div key={group.title} className="mb-4">
                <p className="px-3 pb-1 text-xs font-semibold tracking-wide text-slate-400 uppercase">{group.title}</p>
                {group.items.filter((item) => !item.adminOnly || yonetici).map((item) => (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    end={item.path === '/'}
                    onClick={() => setOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium ${
                        isActive || item.altYollar?.some((y) => pathname === y || pathname.startsWith(`${y}/`)) ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100'
                      }`
                    }
                  >
                    <span aria-hidden>{item.icon}</span>
                    {item.label}
                  </NavLink>
                ))}
              </div>
            ))}
          </nav>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-16 print:hidden items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 lg:px-8">
            <button
              type="button"
              className="rounded-md p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              onClick={() => setOpen(true)}
              aria-label="Menüyü aç"
            >
              ☰
            </button>
            <CalismaYiliRozeti className="mr-auto lg:mr-0" />
            <div className="flex items-center gap-3">
              <span className="hidden sm:block">
                {BULUT_MODU ? <BulutDurumu /> : <ApiStatus />}
              </span>
              <KullaniciMenu />
            </div>
          </header>
          <main className="flex-1 overflow-y-auto p-4 lg:p-8 print:overflow-visible print:p-0">
            <BulutUyarilari className="mb-4" />
            <SifreUyarisi className="mb-4" />
            <SaltOkunurUyarisi className="mb-4" />
            <GeciciSifreKapisi>
              <Outlet />
            </GeciciSifreKapisi>
          </main>
        </div>
      </div>
    </SilmeProvider>
  );
}
