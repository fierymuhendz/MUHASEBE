import { useEffect, type ComponentType } from 'react';
import { Link } from 'react-router-dom';
import { formatMoney } from '@muhasebe/shared';
import { ApiStatus } from '@/components/ApiStatus';
import { Brand } from '@/components/Brand';
import {
  ArrowDownLeftIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  BankIcon,
  BoxIcon,
  CashIcon,
  ChartIcon,
  ChequeIcon,
  InvoiceIcon,
  SettingsIcon,
  UsersIcon,
} from '@/components/icons';
import { BOS_VERI, useCariStore } from '@/data/cariStore';
import { MAIN_MODULES, NAVIGATION } from '@/navigation';
import { useAuth } from '@/auth/AuthContext';
import { CalismaYiliRozeti } from '@/components/devir/CalismaYiliRozeti';
import { DevirDugmesi } from '@/components/devir/DevirModal';
import { GeciciSifreKapisi, KullaniciMenu, SaltOkunurUyarisi, SifreUyarisi } from '@/auth/OturumParcalari';
import { BulutDurumu, BulutUyarilari } from '@/components/bulut/BulutParcalari';
import { BULUT_MODU } from '@/lib/supabase';
import { YuklemeOnerisi } from '@/components/pwa/MobilUygulama';

/* ------------------------------------------------------------------ */
/* Özet şeridi                                                          */
/* ------------------------------------------------------------------ */

type OzetKey = 'kasa' | 'banka' | 'alacak' | 'borc';

const OZET: { key: OzetKey; label: string; icon: ComponentType<{ className?: string }>; tone: string }[] = [
  { key: 'kasa', label: 'Kasadaki nakit', icon: CashIcon, tone: 'bg-amber-50 text-amber-600' },
  { key: 'banka', label: 'Bankadaki nakit', icon: BankIcon, tone: 'bg-sky-50 text-sky-600' },
  { key: 'alacak', label: 'Cari alacak toplamı', icon: ArrowDownLeftIcon, tone: 'bg-emerald-50 text-emerald-600' },
  { key: 'borc', label: 'Cari borç toplamı', icon: ArrowUpRightIcon, tone: 'bg-rose-50 text-rose-600' },
];

function SummaryStrip() {
  const store = useCariStore();
  // Tüm rakamlar ortak veri deposundan hesaplanır.
  const kasalar = store.kasalar.filter((k) => k.aktif);
  const bankalar = store.bankaHesaplari.filter((b) => b.aktif);
  const cariBakiye = new Map<string, number>();
  for (const h of store.hareketler) cariBakiye.set(h.cariId, (cariBakiye.get(h.cariId) ?? 0) + h.borc - h.alacak);
  const bakiyeler = [...cariBakiye.values()];
  const alacaklar = bakiyeler.filter((b) => b > 0);
  const borclar = bakiyeler.filter((b) => b < 0);
  const deger: Record<OzetKey, { value: number; hint: string }> = {
    kasa: {
      value: kasalar.reduce((t, k) => t + store.kasaBakiyesi(k.id), 0),
      hint: `${kasalar.length} kasa`,
    },
    banka: {
      value: bankalar.reduce((t, b) => t + store.bankaBakiyesi(b.id), 0),
      hint: `${bankalar.length} hesap`,
    },
    alacak: {
      value: alacaklar.reduce((t, b) => t + b, 0),
      hint: `${alacaklar.length} cari`,
    },
    borc: {
      value: borclar.reduce((t, b) => t - b, 0),
      hint: `${borclar.length} cari`,
    },
  };
  const ozet = OZET.map((s) => ({ ...s, ...deger[s.key] }));
  return (
    <section
      aria-label="Özet bakiyeler"
      className="grid grid-cols-2 divide-slate-100 rounded-2xl border border-slate-200/80 bg-white shadow-sm lg:grid-cols-4 lg:divide-x [&>*:nth-child(-n+2)]:border-b [&>*:nth-child(-n+2)]:border-slate-100 lg:[&>*:nth-child(-n+2)]:border-b-0"
    >
      {ozet.map((s) => {
        const { icon: Icon, tone } = s;
        return (
          <div key={s.key} className="flex items-center gap-3 px-3.5 py-3 sm:px-4">
            <span className={`hidden size-9 shrink-0 place-items-center rounded-xl sm:grid ${tone}`}>
              <Icon className="size-[18px]" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-slate-500">{s.label}</p>
              <p className="truncate text-base font-semibold text-slate-900 tabular-nums">{formatMoney(s.value)}</p>
            </div>
            <span className="ml-auto hidden shrink-0 text-xs text-slate-400 xl:block">{s.hint}</span>
          </div>
        );
      })}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Modül kartları                                                       */
/* ------------------------------------------------------------------ */

const MODULE_STYLE: Record<
  string,
  {
    icon: ComponentType<{ className?: string }>;
    gradient: string;
    glow: string;
  }
> = {
  '/cari': {
    icon: UsersIcon,
    gradient: 'from-brand-500 to-indigo-500',
    glow: 'group-hover:shadow-brand-500/20',
  },
  '/kasa': {
    icon: CashIcon,
    gradient: 'from-amber-400 to-orange-500',
    glow: 'group-hover:shadow-amber-500/20',
  },
  '/banka': {
    icon: BankIcon,
    gradient: 'from-sky-400 to-cyan-500',
    glow: 'group-hover:shadow-sky-500/20',
  },
  '/cek': {
    icon: ChequeIcon,
    gradient: 'from-violet-500 to-fuchsia-500',
    glow: 'group-hover:shadow-violet-500/20',
  },
  '/faturalar': {
    icon: InvoiceIcon,
    gradient: 'from-emerald-400 to-teal-500',
    glow: 'group-hover:shadow-emerald-500/20',
  },
  '/stok': {
    icon: BoxIcon,
    gradient: 'from-lime-400 to-green-600',
    glow: 'group-hover:shadow-green-500/20',
  },
  '/raporlar': {
    icon: ChartIcon,
    gradient: 'from-rose-400 to-pink-500',
    glow: 'group-hover:shadow-rose-500/20',
  },
};

/** Henüz rengi tanımlanmamış yeni bir modül nötr görünür (başka modülün rengini almaz). */
const VARSAYILAN_MODUL_STIL = { icon: ArrowRightIcon, gradient: 'from-slate-400 to-slate-600', glow: 'group-hover:shadow-slate-500/20' };

function ModuleGrid() {
  const store = useCariStore();
  // Stok kartı durum satırı depodan gelir.
  const stoklu = store.stoklar.filter((x) => x.tur !== 'hizmet');
  const kritik = stoklu.filter((x) => store.stokKritik(x.id)).length;
  const portfoy = store.cekler.filter((c) => c.durum === 'portfoy').length;
  const stats: Record<string, string> = {
    '/cari': `${store.cariler.length} kart`,
    '/kasa': `${store.kasalar.length} kasa · ${store.kasaHareketleri.length} hareket`,
    '/banka': `${store.bankaHesaplari.length} hesap · ${store.bankaHareketleri.length} hareket`,
    '/cek': `${store.cekler.length} çek · ${portfoy} portföyde`,
    '/faturalar': `${store.faturalar.length} fatura`,
    '/stok': `${store.stoklar.length} kart · ${kritik} kritik stokta`,
    '/raporlar': 'Genel durum raporu',
  };
  return (
    <nav aria-label="Modüller" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {MAIN_MODULES.map((m, i) => {
        const { icon: Icon, gradient, glow } = MODULE_STYLE[m.path] ?? VARSAYILAN_MODUL_STIL;
        return (
          <Link
            key={m.path}
            to={m.path}
            // Son kart (Raporlar) ızgaradaki boşluğu doldurmak için iki sütun kaplar.
            className={`${i === MAIN_MODULES.length - 1 ? 'sm:col-span-2 ' : ''}login-enter group relative flex min-h-36 flex-col sm:min-h-44 overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm transition duration-200 outline-none hover:-translate-y-1 hover:border-slate-300 hover:shadow-xl focus-visible:ring-4 focus-visible:ring-brand-500/25`}
            style={{ animationDelay: `${i * 50}ms` }}
          >
            {/* Köşedeki yumuşak renk lekesi */}
            <div
              className={`pointer-events-none absolute -top-16 -right-16 size-44 rounded-full bg-gradient-to-br ${gradient} opacity-[0.08] blur-2xl transition-opacity group-hover:opacity-20`}
            />
            <div className="flex items-start justify-between">
              <span
                className={`grid size-14 place-items-center rounded-2xl bg-gradient-to-br ${gradient} text-white shadow-lg shadow-slate-900/10 transition ${glow}`}
              >
                <Icon className="size-7" />
              </span>
              <span className="grid size-9 place-items-center rounded-full bg-slate-50 text-slate-400 transition group-hover:bg-slate-900 group-hover:text-white">
                <ArrowRightIcon className="size-4 transition-transform group-hover:translate-x-0.5" />
              </span>
            </div>
            <div className="mt-auto pt-4 sm:pt-6">
              <h2 className="text-xl font-semibold tracking-tight text-slate-900">{m.label}</h2>
              <p className="mt-1 text-sm text-slate-500">{m.description}</p>
              <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600">
                <span className={`size-1.5 rounded-full bg-gradient-to-br ${gradient}`} />
                {stats[m.path]}
              </p>
            </div>
          </Link>
        );
      })}
    </nav>
  );
}

/** Kartlarda olmayan sayfalar (yan menüdeki "Diğer" grubu): ana ekrandan da ulaşılsın. */
function DigerBaglantilar({ yonetici }: { yonetici: boolean }) {
  const ogeler = NAVIGATION.find((g) => g.title === 'Diğer')?.items.filter((i) => !i.adminOnly || yonetici) ?? [];
  if (!ogeler.length) return null;
  return (
    <nav aria-label="Diğer sayfalar" className="mt-6 flex flex-wrap gap-2">
      {ogeler.map((o) => (
        <Link
          key={o.path}
          to={o.path}
          title={o.description}
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 shadow-xs hover:border-slate-300 hover:bg-slate-50"
        >
          <o.icon className="size-4 text-slate-500" />
          {o.label}
        </Link>
      ))}
    </nav>
  );
}

/* ------------------------------------------------------------------ */
/* Sayfa                                                               */
/* ------------------------------------------------------------------ */

function greeting(date: Date) {
  const h = date.getHours();
  if (h < 6) return 'İyi geceler';
  if (h < 12) return 'Günaydın';
  if (h < 18) return 'İyi günler';
  return 'İyi akşamlar';
}

export function HomePage() {
  const now = new Date();
  const today = new Intl.DateTimeFormat('tr-TR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(now);
  const { kullanici } = useAuth();
  const ad = kullanici?.adSoyad.split(/\s+/)[0];
  useEffect(() => {
    document.title = 'Ana Ekran · Muhasebe';
  }, []);

  return (
    <div className="relative min-h-full overflow-hidden bg-slate-50">
      {/* Arka plan: giriş ekranıyla uyumlu hafif ışık lekeleri */}
      <div className="pointer-events-none absolute -top-40 -left-32 size-[32rem] rounded-full bg-brand-500/10 blur-3xl" />
      <div className="pointer-events-none absolute -top-24 right-[-8rem] size-[28rem] rounded-full bg-violet-500/10 blur-3xl" />

      <header className="ust-guvenli relative z-10 border-b border-slate-200/70 bg-white/70 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Brand />
          <div className="flex items-center gap-2 sm:gap-3">
            <CalismaYiliRozeti className="hidden md:flex" />
            <span className="hidden sm:block">{BULUT_MODU ? <BulutDurumu /> : <ApiStatus />}</span>
            <Link
              to="/ayarlar"
              className="grid size-9 place-items-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              aria-label="Ayarlar"
            >
              <SettingsIcon className="size-5" />
            </Link>
            <KullaniciMenu />
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl px-4 py-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-8">
        <CalismaYiliRozeti className="mb-4 md:hidden" />
        <YuklemeOnerisi className="mb-4" />
        <BulutUyarilari className="mb-4" />
        <SifreUyarisi className="mb-4" />
        <SaltOkunurUyarisi className="mb-4" />
        <GeciciSifreKapisi>
          <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="text-sm text-slate-500 first-letter:uppercase">{today}</p>
              <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
                {greeting(now)}
                {ad ? `, ${ad}` : ''}
              </h1>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-3">
              {!BOS_VERI && <p className="text-xs text-slate-400">Örnek veriler gösteriliyor</p>}
              <DevirDugmesi />
            </div>
          </div>

          <SummaryStrip />

          <h2 className="mt-8 mb-3 text-sm font-semibold tracking-wide text-slate-500 uppercase">Modüller</h2>
          <ModuleGrid />
        <DigerBaglantilar yonetici={kullanici?.rol === 'admin'} />
        </GeciciSifreKapisi>
      </main>
    </div>
  );
}
