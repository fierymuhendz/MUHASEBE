import { Link, useNavigate } from 'react-router-dom';
import { KULLANICI_ROL_ETIKET } from '@muhasebe/shared';
import { useState } from 'react';
import { AlertIcon, CloseIcon, LogoutIcon } from '@/components/icons';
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

const UYARI_KAPALI = 'muhasebe.sifreUyarisiKapali';

/** Varsayılan/geçici şifreyle giriş yapıldıysa şifre değiştirme uyarısı (oturum boyunca kapatılabilir). */
export function SifreUyarisi({ className = '' }: { className?: string }) {
  const { kullanici } = useAuth();
  const [kapali, setKapali] = useState(() => {
    try {
      return sessionStorage.getItem(UYARI_KAPALI) === '1';
    } catch {
      return false;
    }
  });
  if (!kullanici?.sifreDegistirilmeli || kapali) return null;
  const kapat = () => {
    try {
      sessionStorage.setItem(UYARI_KAPALI, '1');
    } catch {
      /* gizli sekme */
    }
    setKapali(true);
  };
  return (
    <div
      role="status"
      className={`flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 py-1.5 pr-1.5 pl-3 text-sm text-amber-900 print:hidden ${className}`}
    >
      <AlertIcon className="size-4 shrink-0 text-amber-600" />
      <span className="min-w-0 flex-1 truncate">
        <span className="font-medium">Geçici şifreyle giriş yaptınız.</span>
        <span className="hidden sm:inline"> Güvenliğiniz için şifrenizi değiştirin.</span>
      </span>
      <Link to="/hesap" className="shrink-0 rounded-lg px-2 py-1 font-medium text-amber-900 underline underline-offset-2 hover:bg-amber-100">
        Değiştir
      </Link>
      <button type="button" onClick={kapat} aria-label="Uyarıyı kapat" className="grid size-8 shrink-0 place-items-center rounded-lg text-amber-700 hover:bg-amber-100">
        <CloseIcon className="size-4" />
      </button>
    </div>
  );
}
