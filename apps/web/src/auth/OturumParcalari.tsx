import { Link, useNavigate } from 'react-router-dom';
import { KULLANICI_ROL_ETIKET } from '@muhasebe/shared';
import { LogoutIcon } from '@/components/icons';
import { useAuth } from './AuthContext';
import { useCalismaYili } from '@/data/cariStore';
import { TemaDugmesi } from '@/components/TemaDugmesi';

/** Üst çubuktaki kullanıcı adı (Hesabım'a gider) ve çıkış düğmesi. */
export function KullaniciMenu() {
  const { kullanici, cikis } = useAuth();
  const { yilSec } = useCalismaYili();
  const navigate = useNavigate();
  if (!kullanici) return null;

  const basHarf = kullanici.adSoyad
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toLocaleUpperCase('tr-TR'))
    .join('');

  async function cikisYap() {
    await cikis();
    yilSec(null); // bir sonraki girişte çalışma yılı yeniden sorulur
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
        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100 hover:text-slate-900"
      >
        <LogoutIcon className="size-4" />
        <span className="hidden sm:inline">Çıkış</span>
      </button>
    </div>
  );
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
        <span className="font-medium">Varsayılan/geçici şifreyle giriş yaptınız.</span> Güvenliğiniz için şifrenizi
        değiştirin.
      </span>
      <Link to="/hesap" className="font-medium text-amber-900 underline underline-offset-2 hover:no-underline">
        Şifreyi değiştir
      </Link>
    </div>
  );
}
