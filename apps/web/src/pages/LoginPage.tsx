import { useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/auth/AuthContext';
import { useCalismaYili } from '@/data/cariStore';

/** Yalnızca uygulama içi yollara dönülür (açık yönlendirme engeli). */
function guvenliDonus(sonra: string | null): string {
  return sonra && sonra.startsWith('/') && !sonra.startsWith('//') ? sonra : '/';
}

/* ------------------------------------------------------------------ */
/* Simgeler (harici bağımlılık olmadan, satır içi SVG)                  */
/* ------------------------------------------------------------------ */

type IconProps = { className?: string };

const MailIcon = ({ className }: IconProps) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className={className} aria-hidden>
    <rect x="3" y="5" width="18" height="14" rx="2.5" />
    <path d="m4 7 8 6 8-6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const LockIcon = ({ className }: IconProps) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className={className} aria-hidden>
    <rect x="4" y="10.5" width="16" height="10" rx="2.5" />
    <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" strokeLinecap="round" />
  </svg>
);

const EyeIcon = ({ className }: IconProps) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className={className} aria-hidden>
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" strokeLinejoin="round" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

const EyeOffIcon = ({ className }: IconProps) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className={className} aria-hidden>
    <path d="M10.6 5.6A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-2.6 3.4M6.6 6.6C3.9 8.4 2.5 12 2.5 12S6 18.5 12 18.5a9 9 0 0 0 4.6-1.2" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2M3 3l18 18" strokeLinecap="round" />
  </svg>
);

const ArrowIcon = ({ className }: IconProps) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className={className} aria-hidden>
    <path d="M5 12h14m-5-5 5 5-5 5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const ShieldIcon = ({ className }: IconProps) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className={className} aria-hidden>
    <path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6L12 3Z" strokeLinejoin="round" />
    <path d="m9 12 2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const Spinner = () => (
  <svg viewBox="0 0 24 24" className="size-5 animate-spin" aria-hidden>
    <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity={0.25} strokeWidth={3} />
    <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" />
  </svg>
);

/* ------------------------------------------------------------------ */
/* Sol tanıtım paneli                                                  */
/* ------------------------------------------------------------------ */

const BARS = [38, 52, 44, 66, 58, 74, 62, 84, 78, 92];

function Showcase() {
  return (
    <aside className="relative hidden overflow-hidden bg-slate-950 lg:flex lg:w-1/2 xl:w-[55%]">
      {/* Arka plan: ızgara + renkli ışık lekeleri */}
      <div
        className="absolute inset-0 opacity-[0.15]"
        style={{
          backgroundImage:
            'linear-gradient(rgba(148,163,184,.35) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,.35) 1px, transparent 1px)',
          backgroundSize: '44px 44px',
          maskImage: 'radial-gradient(ellipse at 40% 40%, black 30%, transparent 75%)',
          WebkitMaskImage: 'radial-gradient(ellipse at 40% 40%, black 30%, transparent 75%)',
        }}
      />
      <div className="login-blob absolute -top-32 -left-24 size-[28rem] rounded-full bg-brand-600/40 blur-3xl" />
      <div className="login-blob login-blob--slow absolute -right-24 bottom-[-6rem] size-[26rem] rounded-full bg-violet-600/30 blur-3xl" />
      <div className="login-blob absolute top-1/3 right-1/4 size-64 rounded-full bg-cyan-400/20 blur-3xl" />

      <div className="relative z-10 flex w-full flex-col justify-between p-12 xl:p-16">
        {/* Logo */}
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-violet-500 text-lg font-bold text-white shadow-lg shadow-brand-600/40">
            M
          </span>
          <span className="text-lg font-semibold tracking-tight text-white">Muhasebe</span>
        </div>

        {/* Başlık + önizleme kartları */}
        <div className="max-w-xl">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium text-slate-300 backdrop-blur">
            <span className="size-1.5 rounded-full bg-emerald-400" />
            Ön muhasebe · Fatura · Cari · Stok
          </span>
          <h2 className="mt-6 text-4xl leading-tight font-semibold tracking-tight text-white xl:text-5xl">
            İşletmenizin finansı,{' '}
            <span className="bg-gradient-to-r from-sky-300 via-brand-100 to-violet-300 bg-clip-text text-transparent">
              tek ekranda.
            </span>
          </h2>
          <p className="mt-4 max-w-md text-base leading-relaxed text-slate-400">
            Faturalarınızı, cari hesaplarınızı ve nakit akışınızı gerçek zamanlı takip edin.
          </p>

          <div className="relative mt-12 h-64">
            {/* Ana kart: nakit akışı grafiği */}
            <div className="login-float absolute inset-x-0 top-0 mr-16 rounded-2xl border border-white/10 bg-white/[0.06] p-5 shadow-2xl backdrop-blur-xl">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-400">Nakit akışı · Son 10 hafta</p>
                  <p className="mt-1 text-2xl font-semibold text-white tabular-nums">₺ 1.284.560</p>
                </div>
                <span className="rounded-full bg-emerald-400/15 px-2 py-0.5 text-xs font-semibold text-emerald-300">
                  +18,4%
                </span>
              </div>
              <div className="mt-5 flex h-24 items-end gap-2">
                {BARS.map((h, i) => (
                  <div
                    key={i}
                    className="login-bar flex-1 rounded-t-md bg-gradient-to-t from-brand-600/70 to-sky-400/90"
                    style={{ height: `${h}%`, animationDelay: `${i * 60}ms` }}
                  />
                ))}
              </div>
            </div>

            {/* Küçük kart: tahsilat */}
            <div className="login-float login-float--delay absolute right-0 bottom-0 w-56 rounded-2xl border border-white/10 bg-slate-900/80 p-4 shadow-2xl backdrop-blur-xl">
              <div className="flex items-center gap-3">
                <span className="grid size-9 place-items-center rounded-xl bg-emerald-400/15 text-emerald-300">
                  <ArrowIcon className="size-4 -rotate-45" />
                </span>
                <div>
                  <p className="text-xs text-slate-400">Tahsilat alındı</p>
                  <p className="text-sm font-semibold text-white tabular-nums">₺ 42.750,00</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-500">© {new Date().getFullYear()} Muhasebe. Tüm hakları saklıdır.</p>
      </div>
    </aside>
  );
}

/* ------------------------------------------------------------------ */
/* Form alanı                                                          */
/* ------------------------------------------------------------------ */

function Field({
  id,
  label,
  icon,
  trailing,
  ...input
}: {
  id: string;
  label: string;
  icon: ReactNode;
  trailing?: ReactNode;
} & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-700">
        {label}
      </label>
      <div className="group relative">
        <span className="pointer-events-none absolute inset-y-0 left-0 grid w-11 place-items-center text-slate-400 transition-colors group-focus-within:text-brand-600">
          {icon}
        </span>
        <input
          id={id}
          {...input}
          className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50/60 pr-11 pl-11 text-[15px] text-slate-900 transition outline-none placeholder:text-slate-400 hover:border-slate-300 focus:border-brand-500 focus:bg-white focus:ring-4 focus:ring-brand-500/15"
        />
        {trailing && <span className="absolute inset-y-0 right-0 grid w-11 place-items-center">{trailing}</span>}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Sayfa                                                               */
/* ------------------------------------------------------------------ */

export function LoginPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { kullanici, giris, demo } = useAuth();
  const { yilSec } = useCalismaYili();
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const donus = guvenliDonus(params.get('sonra'));

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const eposta = String(data.get('email') ?? '');
    const password = String(data.get('password') ?? '');
    const hatirla = data.get('remember') === 'on';

    setError(null);
    setLoading(true);
    try {
      await giris(eposta, password, hatirla);
      // Girişten sonra çalışma yılı seçilir (seçim ekranı ardından istenen sayfaya döner).
      yilSec(null);
      navigate(`/yil-sec${donus !== '/' ? `?sonra=${encodeURIComponent(donus)}` : ''}`, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Giriş yapılamadı. Lütfen tekrar deneyin.');
      setLoading(false);
    }
  }

  // Zaten oturum açıksa giriş ekranını gösterme
  if (kullanici && !loading) return <Navigate to={donus} replace />;

  return (
    <div className="flex min-h-screen">
      <Showcase />

      <main className="relative flex flex-1 items-center justify-center px-6 py-12 sm:px-10">
        {/* Mobilde hafif arka plan ışığı */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-gradient-to-b from-brand-50 to-transparent lg:hidden" />

        <div className="login-enter relative w-full max-w-[400px]">
          {/* Mobil logo */}
          <div className="mb-10 flex items-center gap-3 lg:hidden">
            <span className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-violet-500 text-lg font-bold text-white shadow-lg shadow-brand-600/30">
              M
            </span>
            <span className="text-lg font-semibold tracking-tight text-slate-900">Muhasebe</span>
          </div>

          <h1 className="text-3xl font-semibold tracking-tight text-slate-900">Tekrar hoş geldiniz</h1>
          <p className="mt-2 text-[15px] text-slate-500">Devam etmek için hesabınıza giriş yapın.</p>

          <form onSubmit={onSubmit} className="mt-10 space-y-5">
            <Field
              id="email"
              name="email"
              // type="text": mobilde "admin" gibi kısa adla girişte tarayıcı doğrulaması engellemesin
              type="text"
              inputMode="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              label="E-posta"
              placeholder="ad.soyad@firma.com"
              autoComplete="username"
              required
              autoFocus
              icon={<MailIcon className="size-5" />}
            />

            <Field
              id="password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              label="Şifre"
              placeholder="••••••••"
              autoComplete="current-password"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              required
              icon={<LockIcon className="size-5" />}
              trailing={
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="rounded-md p-1 text-slate-400 transition hover:text-slate-700 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                  aria-label={showPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
                >
                  {showPassword ? <EyeOffIcon className="size-5" /> : <EyeIcon className="size-5" />}
                </button>
              }
            />

            <div className="flex items-center">
              <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-600 select-none">
                <input
                  type="checkbox"
                  name="remember"
                  className="size-4 cursor-pointer rounded border-slate-300 accent-brand-600"
                />
                Beni hatırla
              </label>
            </div>

            {error && (
              <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="group relative flex h-12 w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-gradient-to-r from-brand-600 to-violet-600 font-medium text-white shadow-lg shadow-brand-600/25 transition hover:shadow-xl hover:shadow-brand-600/30 focus-visible:ring-4 focus-visible:ring-brand-500/30 focus-visible:outline-none active:scale-[0.99] disabled:cursor-wait disabled:opacity-80"
            >
              <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-700 group-hover:translate-x-full" />
              {loading ? (
                <>
                  <Spinner /> Giriş yapılıyor…
                </>
              ) : (
                <>
                  Giriş yap
                  <ArrowIcon className="size-4 transition-transform group-hover:translate-x-0.5" />
                </>
              )}
            </button>
          </form>

          {demo && (
            <div className="mt-8 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-relaxed text-amber-800">
              <span className="font-medium">Demo ortamı:</span> Sunucu yok; kullanıcılar ve veriler yalnızca bu
              tarayıcıda saklanır. Gerçek kullanım için API ile çalıştırın.
            </div>
          )}

          {/* Yalnızca admin kullanıcı ekler bilgisi */}
          <div className="mt-8 flex gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <ShieldIcon className="mt-0.5 size-5 shrink-0 text-brand-600" />
            <p className="text-sm leading-relaxed text-slate-600">
              Hesaplar yalnızca <span className="font-medium text-slate-800">sistem yöneticisi</span> tarafından
              oluşturulur. Erişiminiz yoksa veya şifrenizi unuttuysanız yöneticinize başvurun.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
