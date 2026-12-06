import { useEffect, useRef, useState, type ReactNode } from 'react';
import { bulutBekleyenVar } from '@/data/bulutSenkron';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { KULLANICI_ROL_ETIKET } from '@muhasebe/shared';
import { LogoutIcon, MoonIcon, SunIcon, UserIcon } from '@/components/icons';
import { useTema } from '@/lib/tema';
import { useGeriTusu } from '@/lib/geriTusu';
import { useAuth } from './AuthContext';
import { useFirma } from '@/data/firma';
import { TemaDugmesi } from '@/components/TemaDugmesi';
import { bildirimleriTemizle } from '@/lib/bildirim';

/** Üst çubuktaki kullanıcı adı (Hesabım'a gider) ve çıkış düğmesi. */
export function KullaniciMenu() {
  const { kullanici, cikis } = useAuth();
  const { firmaSec } = useFirma();
  const navigate = useNavigate();
  const [cikisOnayi, setCikisOnayi] = useState(false);
  if (!kullanici) return null;

  const basHarf = kullanici.adSoyad
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toLocaleUpperCase('tr-TR'))
    .join('');

  async function cikisYap() {
    // Buluta yazılmamış değişiklik varsa ilk tıklamada uyarılır (çıkışta tarayıcıdaki bekleyenler silinir).
    if (bulutBekleyenVar() && !cikisOnayi) {
      setCikisOnayi(true);
      return;
    }
    await cikis();
    void bildirimleriTemizle(); // rozet ve kilit ekranındaki tutarlar kalmasın
    firmaSec(null); // bir sonraki girişte firma ve çalışma yılı yeniden sorulur
    navigate('/giris', { replace: true });
  }

  const cikisEtiketi = cikisOnayi ? 'Kaydedilmemiş değişiklikler kaybolacak · Yine de çık' : 'Çıkış';

  return (
    <div className="flex items-center gap-1 sm:gap-2">
      {/* Geniş ekran: tema, ad ve çıkış üst çubukta. */}
      <span className="hidden sm:contents">
        <TemaDugmesi />
      </span>
      <Link to="/hesap" className="hidden items-center gap-2 rounded-full py-1 pr-3 pl-1 text-sm text-slate-700 hover:bg-slate-100 sm:flex" title="Hesabım">
        <span className="grid size-8 place-items-center rounded-full bg-brand-100 text-xs font-semibold text-brand-700">{basHarf || '?'}</span>
        <span className="flex flex-col leading-tight">
          <span className="font-medium">{kullanici.adSoyad}</span>
          <span className="text-xs text-slate-400">{KULLANICI_ROL_ETIKET[kullanici.rol]}</span>
        </span>
      </Link>
      <button
        type="button"
        onClick={cikisYap}
        className="hidden items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100 hover:text-slate-900 sm:inline-flex"
      >
        <LogoutIcon className="size-4" />
        <span className={cikisOnayi ? 'text-rose-700' : ''}>{cikisEtiketi}</span>
      </button>
      {/* Telefon: yalnızca baş harfler; dokununca hesap menüsü (başlığa yer kalsın). */}
      <HesapMenusu basHarf={basHarf} adSoyad={kullanici.adSoyad} rol={KULLANICI_ROL_ETIKET[kullanici.rol]} cikisEtiketi={cikisEtiketi} cikisOnayi={cikisOnayi} onCikis={cikisYap} />
    </div>
  );
}

function HesapMenusu({
  basHarf,
  adSoyad,
  rol,
  cikisEtiketi,
  cikisOnayi,
  onCikis,
}: {
  basHarf: string;
  adSoyad: string;
  rol: string;
  cikisEtiketi: string;
  cikisOnayi: boolean;
  onCikis: () => void;
}) {
  const [acik, setAcik] = useState(false);
  const { koyu, temaSec } = useTema();
  const ref = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();
  useGeriTusu(acik, () => setAcik(false));
  useEffect(() => setAcik(false), [pathname]);
  useEffect(() => {
    if (!acik) return;
    const kapat = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) setAcik(false);
    };
    document.addEventListener('pointerdown', kapat, true);
    document.addEventListener('keydown', kapat);
    return () => {
      document.removeEventListener('pointerdown', kapat, true);
      document.removeEventListener('keydown', kapat);
    };
  }, [acik]);
  const oge = 'flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium text-slate-700 hover:bg-slate-50';
  return (
    <div ref={ref} className="relative sm:hidden">
      <button
        type="button"
        onClick={() => setAcik((a) => !a)}
        aria-haspopup="menu"
        aria-expanded={acik}
        aria-label={`Hesap menüsü: ${adSoyad}`}
        className="dokunma-serbest dokunma-genis grid size-10 place-items-center rounded-full bg-brand-100 text-xs font-semibold text-brand-700"
      >
        {basHarf || '?'}
      </button>
      {acik && (
        <div role="menu" className="absolute top-full right-0 z-(--z-menu) mt-2 w-64 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl shadow-slate-900/10">
          <div className="px-3 py-2">
            <p className="truncate text-sm font-semibold text-slate-900">{adSoyad}</p>
            <p className="text-xs text-slate-500">{rol}</p>
          </div>
          <Link to="/hesap" role="menuitem" className={oge}>
            <UserIcon className="size-5 text-slate-400" />
            Hesabım
          </Link>
          <button type="button" role="menuitem" onClick={() => temaSec(koyu ? 'acik' : 'koyu')} className={oge}>
            {koyu ? <SunIcon className="size-5 text-slate-400" /> : <MoonIcon className="size-5 text-slate-400" />}
            {koyu ? 'Açık tema' : 'Karanlık mod'}
          </button>
          <button type="button" role="menuitem" onClick={onCikis} className={`${oge} ${cikisOnayi ? 'text-rose-700' : ''}`}>
            <LogoutIcon className="size-5 text-slate-400" />
            {cikisEtiketi}
          </button>
        </div>
      )}
    </div>
  );
}

/** Seçili firmada yalnızca görüntüleme yetkisi varsa sürekli görünen bilgi. */
export function SaltOkunurUyarisi({ className = '' }: { className?: string }) {
  const { saltOkunur } = useFirma();
  if (!saltOkunur) return null;
  return (
    <div role="status" className={`rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-sm text-sky-800 print:hidden ${className}`}>
      <span className="font-medium">Salt okunur:</span> Bu firmada yalnızca görüntüleme yetkiniz var; kayıt ekleyemez, değiştiremez ve silemezsiniz.
    </div>
  );
}

/** Geçici şifreyle girildiyse şifre değiştirilmeden uygulama kullanılamaz (yalnızca Hesabım sayfası açılır). */
export function GeciciSifreKapisi({ children }: { children: ReactNode }) {
  const { kullanici } = useAuth();
  const { pathname } = useLocation();
  if (!kullanici?.sifreDegistirilmeli || pathname.endsWith('/hesap')) return <>{children}</>;
  return <Navigate to="/hesap" replace />;
}

/** Varsayılan/geçici şifreyle giriş yapıldıysa şifre değiştirme uyarısı. */
export function SifreUyarisi({ className = '' }: { className?: string }) {
  const { kullanici } = useAuth();
  if (!kullanici?.sifreDegistirilmeli) return null;
  return (
    <div
      role="status"
      className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800 print:hidden ${className}`}
    >
      <span>
        <span className="font-medium">Geçici şifreyle giriş yaptınız.</span> Devam etmek için önce şifrenizi
        değiştirin.
      </span>
      <Link to="/hesap" className="font-medium text-amber-900 underline underline-offset-2 hover:no-underline">
        Şifreyi değiştir
      </Link>
    </div>
  );
}
