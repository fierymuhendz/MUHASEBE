import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { ALL_NAV_ITEMS, NAVIGATION, type NavItem } from '@/navigation';
import { ApiStatus } from '@/components/ApiStatus';
import { Brand } from '@/components/Brand';
import { useAuth } from '@/auth/AuthContext';
import { GeciciSifreKapisi, KullaniciMenu, SaltOkunurUyarisi, SifreUyarisi } from '@/auth/OturumParcalari';
import { BulutDurumu, BulutEsitle, BulutUyarilari } from '@/components/bulut/BulutParcalari';
import { BULUT_MODU } from '@/lib/supabase';
import { CalismaYiliRozeti } from '@/components/devir/CalismaYiliRozeti';
import { SilmeProvider } from '@/components/silme/SilmeProvider';
import { CloseIcon, HomeIcon, InvoiceIcon, MenuIcon, PlusIcon, UsersIcon } from '@/components/icons';
import { HIZLI_ISLEMLER } from '@/components/HizliIslemler';
import { useGeriTusu } from '@/lib/geriTusu';
import { dokunmatik } from '@/lib/cihaz';

/** Menüde olmayan sayfaların başlıkları (sekme başlığı ve mobil üst çubuk için). */
const EK_BASLIKLAR: [string, string][] = [
  ['/cari/vade-takibi', 'Vade Takibi'],
  ['/hesap', 'Hesabım'],
  ['/kullanicilar', 'Kullanıcılar'],
];

function aktifOge(pathname: string): NavItem | undefined {
  return ALL_NAV_ITEMS.filter((i) => (i.path === '/' ? pathname === '/' : pathname === i.path || pathname.startsWith(`${i.path}/`))).sort(
    (a, b) => b.path.length - a.path.length,
  )[0];
}

export function sayfaBasligi(pathname: string): string {
  const ek = EK_BASLIKLAR.find(([y]) => pathname === y || pathname.startsWith(`${y}/`));
  if (ek) return ek[1];
  return aktifOge(pathname)?.label ?? 'Muhasebe';
}

export function AppLayout() {
  const [open, setOpen] = useState(false);
  const [hizli, setHizli] = useState(false);
  const { kullanici } = useAuth();
  const yonetici = kullanici?.rol === 'admin';
  const { pathname, search } = useLocation();
  const baslik = sayfaBasligi(pathname);

  // Her sekmenin kendi başlığı olsun: "Kasa · Muhasebe".
  useEffect(() => {
    document.title = pathname === '/' ? 'Ana Ekran · Muhasebe' : `${baslik} · Muhasebe`;
  }, [baslik, pathname]);

  // Sayfa değişince açık mobil paneller kapansın.
  useEffect(() => {
    setOpen(false);
    setHizli(false);
  }, [pathname, search]);

  // Telefonun geri tuşu açık menüyü / hızlı işlem panelini kapatır.
  useGeriTusu(open, () => setOpen(false));
  useGeriTusu(hizli, () => setHizli(false));

  // Escape açık mobil paneli kapatır.
  useEffect(() => {
    if (!open && !hizli) return;
    const kapat = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      setHizli(false);
    };
    window.addEventListener('keydown', kapat);
    return () => window.removeEventListener('keydown', kapat);
  }, [open, hizli]);

  const seciliMi = (item: NavItem) =>
    item.path === '/' ? pathname === '/' : pathname === item.path || pathname.startsWith(`${item.path}/`) || !!item.altYollar?.some((y) => pathname === y || pathname.startsWith(`${y}/`));

  return (
    <SilmeProvider>
      <div className="flex h-full">
        {/* Mobilde menü arkaplanı */}
        {open && <div className="fixed inset-0 z-(--z-cekmece) touch-none bg-slate-900/40 lg:hidden" onClick={() => setOpen(false)} />}

        <aside
          className={`fixed inset-y-0 left-0 z-(--z-modal) w-64 transform border-r border-slate-200 bg-white transition-[transform,visibility] print:hidden lg:static lg:z-auto lg:w-60 lg:translate-x-0 ${
            // Kapalıyken mobilde görünmez: klavye/ekran okuyucu ekran dışındaki bağlantılara gitmesin.
            open ? 'translate-x-0' : '-translate-x-full max-lg:invisible'
          }`}
        >
          <div className="ust-guvenli flex h-14 items-center justify-between border-b border-slate-200 px-4">
            <Brand />
            <button type="button" className="grid size-11 place-items-center rounded-xl text-slate-500 hover:bg-slate-100 lg:hidden" onClick={() => setOpen(false)} aria-label="Menüyü kapat">
              <CloseIcon className="size-5" />
            </button>
          </div>
          <nav className="h-[calc(100%-3.5rem)] overscroll-contain overflow-y-auto p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]" aria-label="Ana menü">
            {NAVIGATION.map((group) => (
              <div key={group.title} className="mb-4">
                <p className="px-3 pb-1 text-xs font-medium text-slate-400">{group.title}</p>
                {group.items
                  .filter((item) => !item.adminOnly || yonetici)
                  .map((item) => {
                    const secili = seciliMi(item);
                    return (
                      <NavLink
                        key={item.path}
                        to={item.path}
                        end={item.path === '/'}
                        aria-current={secili ? 'page' : undefined}
                        className={`flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition lg:min-h-0 ${
                          secili ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                        }`}
                      >
                        <item.icon className={`size-4.5 shrink-0 ${secili ? 'text-brand-600' : 'text-slate-400'}`} />
                        {item.label}
                      </NavLink>
                    );
                  })}
              </div>
            ))}
            {BULUT_MODU && <BulutEsitle className="border-t border-slate-100 pt-3 lg:hidden" />}
          </nav>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="ust-guvenli flex h-14 shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white px-2 print:hidden sm:px-4 lg:px-8">
            <div className="flex min-w-0 items-center gap-1 lg:gap-3">
              <button
                type="button"
                className="dokunma-serbest dokunma-genis grid size-10 shrink-0 place-items-center rounded-xl text-slate-600 hover:bg-slate-100 lg:hidden"
                onClick={() => setOpen(true)}
                aria-label="Menüyü aç"
              >
                <MenuIcon className="size-5" />
              </button>
              <p className="truncate text-base font-semibold text-slate-900 lg:hidden">{baslik}</p>
              <CalismaYiliRozeti className="hidden lg:flex" />
            </div>
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
              <CalismaYiliRozeti className="lg:hidden" kisa />
              <span className="hidden sm:block">{BULUT_MODU ? <BulutDurumu /> : <ApiStatus />}</span>
              <KullaniciMenu />
            </div>
          </header>
          <main className="flex-1 overflow-y-auto p-4 pb-[calc(6rem+env(safe-area-inset-bottom))] lg:p-8 print:overflow-visible print:p-0">
            <BulutUyarilari className="mb-4" />
            <SifreUyarisi className="mb-4" />
            <SaltOkunurUyarisi className="mb-4" />
            <GeciciSifreKapisi>
              <Outlet />
            </GeciciSifreKapisi>
          </main>

          {/* Mobil alt sekme çubuğu: sık kullanılan sayfalar + hızlı işlem */}
          <nav
            aria-label="Hızlı gezinme"
            className="alt-sekme-cubugu fixed inset-x-0 bottom-0 z-(--z-cubuk) grid grid-cols-5 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur print:hidden lg:hidden"
          >
            <AltSekme to="/" etiket="Ana Ekran" Simge={HomeIcon} secili={pathname === '/'} />
            <AltSekme to="/cari" etiket="Cari" Simge={UsersIcon} secili={pathname.startsWith('/cari')} />
            <div className="grid place-items-center">
              <button
                type="button"
                onClick={() => setHizli(true)}
                aria-label="Hızlı işlem"
                aria-haspopup="dialog"
                aria-expanded={hizli}
                className="-mt-5 grid size-14 place-items-center rounded-full bg-brand-600 text-white shadow-lg shadow-brand-600/30 active:scale-95"
              >
                <PlusIcon className="size-6" />
              </button>
            </div>
            <AltSekme to="/faturalar" etiket="Fatura" Simge={InvoiceIcon} secili={pathname.startsWith('/faturalar')} />
            <button type="button" onClick={() => setOpen(true)} aria-expanded={open} className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium text-slate-500">
              <MenuIcon className="size-5" />
              Menü
            </button>
          </nav>
        </div>
      </div>

      {hizli && (
        <div className="fixed inset-0 z-(--z-modal) lg:hidden" role="dialog" aria-modal="true" aria-label="Hızlı işlem">
          <div className="absolute inset-0 touch-none bg-slate-900/40" onClick={() => setHizli(false)} />
          <div className="login-enter absolute inset-x-0 bottom-0 rounded-t-2xl bg-white p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-base font-semibold text-slate-900">Hızlı işlem</p>
              <button type="button" onClick={() => setHizli(false)} className="grid size-11 place-items-center rounded-xl text-slate-500 hover:bg-slate-100" aria-label="Kapat">
                <CloseIcon className="size-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {HIZLI_ISLEMLER.map((h, i) => (
                <Link key={h.to} to={h.to} autoFocus={i === 0 && !dokunmatik()} onClick={() => setHizli(false)} className="flex min-h-14 items-center gap-3 rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-medium text-slate-800 active:bg-slate-50">
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
                    <h.Simge className="size-4.5" />
                  </span>
                  {h.etiket}
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}
    </SilmeProvider>
  );
}

function AltSekme({ to, etiket, Simge, secili }: { to: string; etiket: string; Simge: NavItem['icon']; secili: boolean }) {
  return (
    <Link
      to={to}
      aria-current={secili ? 'page' : undefined}
      className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium ${secili ? 'text-brand-700' : 'text-slate-500'}`}
    >
      <Simge className="size-5" />
      {etiket}
    </Link>
  );
}
