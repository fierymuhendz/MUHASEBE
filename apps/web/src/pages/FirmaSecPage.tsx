import { Yukleniyor } from '@/components/Yukleniyor';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Brand } from '@/components/Brand';
import { Button } from '@/components/form';
import { ArrowRightIcon, BuildingIcon } from '@/components/icons';
import { KullaniciMenu } from '@/auth/OturumParcalari';
import { useAuth } from '@/auth/AuthContext';
import { useFirma } from '@/data/firma';

/** Yönlendirme hedefi yalnızca uygulama içi yol olabilir. */
function guvenliDonus(v: string | null) {
  return v && v.startsWith('/') && !v.startsWith('//') && !v.startsWith('/firma-sec') ? v : '/';
}

/**
 * Firma seçimi: girişten hemen sonra açılır. Her firmanın verisi tamamen ayrıdır; kullanıcı yalnızca
 * yöneticinin yetki verdiği firmaları görür (yönetici hepsini). Seçimden sonra çalışma yılı sorulur.
 */
export function FirmaSecPage() {
  const { firma: secili, firmalar, hata, firmaSec } = useFirma();
  const { kullanici } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();

  function sec(id: NonNullable<typeof secili>) {
    firmaSec(id);
    const sonra = guvenliDonus(params.get('sonra'));
    // Firma değişince çalışma yılı yeniden seçilir; ardından istenen sayfaya dönülür.
    navigate(`/yil-sec${sonra !== '/' ? `?sonra=${encodeURIComponent(sonra)}` : ''}`, { replace: true });
  }

  return (
    <div className="relative min-h-full overflow-hidden bg-slate-50">
      <div className="pointer-events-none absolute -top-40 -left-32 size-[32rem] rounded-full bg-brand-500/10 blur-3xl" />
      <div className="pointer-events-none absolute -top-24 right-[-8rem] size-[28rem] rounded-full bg-violet-500/10 blur-3xl" />
      <header className="ust-guvenli relative z-10 border-b border-slate-200/70 bg-white/70 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between gap-4 px-4 sm:px-6">
          <Brand />
          <KullaniciMenu />
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="mb-6 flex items-center gap-3">
          <span className="grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-violet-500 text-white shadow-lg shadow-brand-600/20">
            <BuildingIcon className="size-6" />
          </span>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Firma seçin</h1>
            <p className="text-sm text-slate-500">Her firmanın kayıtları tamamen ayrıdır; seçtiğiniz firmanın verileriyle çalışırsınız.</p>
          </div>
        </div>

        {hata && (
          <p role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
            {hata}
          </p>
        )}

        {firmalar === null ? (
          <Yukleniyor metin="Firmalar yükleniyor…" className="p-0" />
        ) : firmalar.length === 0 ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-800">
            <p className="font-medium">Henüz hiçbir firmaya giriş yetkiniz yok.</p>
            <p className="mt-1">Yöneticiniz Ayarlar → Kullanıcılar sayfasından size firma yetkisi verdiğinde burada görünecek.</p>
            <Button variant="secondary" className="mt-4" onClick={() => location.reload()}>
              Yeniden dene
            </Button>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {firmalar.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => sec(f.id)}
                className={`login-enter group flex items-center gap-4 rounded-2xl border bg-white p-5 text-left shadow-sm transition outline-none hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-lg focus-visible:ring-4 focus-visible:ring-brand-500/25 ${
                  secili === f.id ? 'border-brand-400 ring-2 ring-brand-500/20' : 'border-slate-200'
                }`}
              >
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
                  <BuildingIcon className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-semibold text-slate-900">{f.ad}</span>
                  {secili === f.id && <span className="block text-xs font-medium text-brand-600">Şu an açık</span>}
                </span>
                <span className="grid size-9 place-items-center rounded-full bg-slate-50 text-slate-400 transition group-hover:bg-slate-900 group-hover:text-white">
                  <ArrowRightIcon className="size-4" />
                </span>
              </button>
            ))}
          </div>
        )}
        {kullanici?.rol === 'admin' && firmalar && firmalar.length > 0 && (
          <p className="mt-6 text-xs text-slate-400">Yönetici olarak tüm firmalara girebilirsiniz. Kullanıcıların firma yetkileri Ayarlar → Kullanıcılar'dadır.</p>
        )}
      </main>
    </div>
  );
}
