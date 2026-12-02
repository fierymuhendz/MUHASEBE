import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { NAVIGATION } from '@/navigation';
import { ApiStatus } from '@/components/ApiStatus';

export function AppLayout() {
  const [open, setOpen] = useState(false);

  return (
    <div className="flex h-full">
      {/* Mobilde menü arkaplanı */}
      {open && <div className="fixed inset-0 z-20 bg-slate-900/40 lg:hidden" onClick={() => setOpen(false)} />}

      <aside
        className={`fixed inset-y-0 left-0 z-30 w-64 transform border-r border-slate-200 bg-white transition-transform lg:static lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center gap-2 border-b border-slate-200 px-5">
          <span className="grid size-8 place-items-center rounded-lg bg-brand-600 font-bold text-white">M</span>
          <span className="text-lg font-semibold">Muhasebe</span>
        </div>
        <nav className="h-[calc(100%-4rem)] overflow-y-auto p-3">
          {NAVIGATION.map((group) => (
            <div key={group.title} className="mb-4">
              <p className="px-3 pb-1 text-xs font-semibold tracking-wide text-slate-400 uppercase">{group.title}</p>
              {group.items.map((item) => (
                <NavLink
                  key={item.path}
                  to={item.path}
                  end={item.path === '/'}
                  onClick={() => setOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium ${
                      isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100'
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
        <header className="flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 lg:px-8">
          <button
            type="button"
            className="rounded-md p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            onClick={() => setOpen(true)}
            aria-label="Menüyü aç"
          >
            ☰
          </button>
          <div className="text-sm text-slate-500">Demo Firma A.Ş. · 2026 Dönemi</div>
          <div className="flex items-center gap-3">
            <ApiStatus />
            <NavLink to="/giris" className="text-sm text-slate-600 hover:text-slate-900">
              Çıkış
            </NavLink>
          </div>
        </header>
        <main className="flex-1 overflow-y-auto p-4 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
