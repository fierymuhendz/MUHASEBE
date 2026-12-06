import { useState, type ReactNode } from 'react';
import { bulutBekleyenVar } from '@/data/bulutSenkron';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { KULLANICI_ROL_ETIKET } from '@muhasebe/shared';
import { LogoutIcon } from '@/components/icons';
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

  return (
    <div className="flex items-center gap-1 sm:gap-2">
      <TemaDugmesi />
      <Link
        to="/hesap"
        className="flex items-center gap-2 rounded-full py-1 pr-1 pl-1 text-sm text-slate-700 hover:bg-slate-100 sm:pr-3"
        title="Hesabım"
      >
        <span className="grid size-8 place-items-center rounded-full bg-brand-100 text-xs font-semibold text-brand-700">
          {basHarf || '?'}
        </span>
        <span className="hidden flex-col leading-tight sm:flex">
          <span className="font-medium">{kullanici.adSoyad}</span>
          <span className="text-xs text-slate-400">{KULLANICI_ROL_ETIKET[kullanici.rol]}</span>
        </span>
      </Link>
      <button
        type="button"
        onClick={cikisYap}
        className="inline-flex items-center gap-1.5 rounded-full px-2 py-1.5 text-sm text-slate-600 hover:bg-slate-100 hover:text-slate-900 sm:px-3"
      >
        <LogoutIcon className="size-4" />
        {cikisOnayi ? (
          <span className="text-rose-700">Kaydedilmemiş değişiklikler kaybolacak · Yine de çık</span>
        ) : (
          <span className="hidden sm:inline">Çıkış</span>
        )}
      </button>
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
