import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Brand } from '@/components/Brand';
import { Button, inputClass } from '@/components/form';
import { ArrowRightIcon, CalendarIcon } from '@/components/icons';
import { KullaniciMenu } from '@/auth/OturumParcalari';
import { useCalismaYili } from '@/data/cariStore';

/** Yönlendirme hedefi yalnızca uygulama içi yol olabilir. */
function guvenliDonus(v: string | null) {
  return v && v.startsWith('/') && !v.startsWith('//') && !v.startsWith('/yil-sec') ? v : '/';
}

/**
 * Çalışma yılı seçimi: girişten sonra açılır. Her yılın verisi ayrıdır; kayıtlar seçili yılın içinde tarihlenir
 * (çek ve fatura vadeleri hariç). Olmayan bir yıl seçilirse kartlar önceki yıldan kopyalanarak boş açılır.
 */
export function YilSecPage() {
  const { yil: seciliYil, yillar, yilSec, yilVerisi } = useCalismaYili();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const buYil = new Date().getFullYear();
  const yeniSecenekler = useMemo(() => {
    const alt = Math.min(yillar[0] ?? buYil, buYil) - 3;
    const ust = Math.max(yillar[yillar.length - 1] ?? buYil, buYil) + 1;
    const l: number[] = [];
    for (let y = ust; y >= alt; y--) if (!yillar.includes(y)) l.push(y);
    return l;
  }, [yillar, buYil]);
  const [yeni, setYeni] = useState<number>(() => yeniSecenekler[0] ?? buYil + 1);
  const [aciliyor, setAciliyor] = useState(false);
  const [hata, setHata] = useState<string | null>(null);

  // Bulutta yalnızca seçilen yılın verisi indirilir (yeni yılda kartların kopyalanacağı yıl da); veri gelene kadar
  // uygulama yükleniyor ekranı gösterir.
  async function sec(y: number) {
    setHata(null);
    setAciliyor(true);
    try {
      await yilSec(y);
      navigate(guvenliDonus(params.get('sonra')), { replace: true });
    } catch (e) {
      setHata(e instanceof Error ? e.message : 'Yıl açılamadı.');
    } finally {
      setAciliyor(false);
    }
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
            <CalendarIcon className="size-6" />
          </span>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Çalışma yılını seçin</h1>
            <p className="text-sm text-slate-500">Her yılın kayıtları ayrıdır. İşlemler yalnızca seçilen yılın tarihleriyle girilebilir.</p>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {[...yillar].reverse().map((y) => {
            const v = yilVerisi(y);
            const islem = v ? new Set([...v.hareketler, ...v.kasaHareketleri, ...v.bankaHareketleri, ...v.stokHareketleri].map((h) => h.islemId)).size : 0;
            const devir = v?.devirler.find((d) => d.kaynakYil === y - 1);
            return (
              <button
                key={y}
                type="button"
                onClick={() => void sec(y)}
                disabled={aciliyor}
                className={`login-enter group flex items-center gap-4 rounded-2xl border bg-white p-5 text-left shadow-sm transition outline-none hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-lg focus-visible:ring-4 focus-visible:ring-brand-500/25 ${
                  seciliYil === y ? 'border-brand-400 ring-2 ring-brand-500/20' : 'border-slate-200'
                }`}
              >
                <span className="text-3xl font-semibold tracking-tight text-slate-900 tabular-nums">{y}</span>
                <span className="min-w-0 flex-1 text-xs text-slate-500">
                  {/* Yılın verisi bu cihaza yüklüyse özet gösterilir; diğer yıllar seçilince indirilir. */}
                  {v && <span className="block">{islem} işlem · {v.faturalar.length} fatura</span>}
                  {devir && <span className="block text-emerald-600">{y - 1} yılından devir alındı</span>}
                  {seciliYil === y && <span className="block font-medium text-brand-600">Şu an açık</span>}
                </span>
                <span className="grid size-9 place-items-center rounded-full bg-slate-50 text-slate-400 transition group-hover:bg-slate-900 group-hover:text-white">
                  <ArrowRightIcon className="size-4" />
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white/70 p-5">
          <p className="text-sm font-medium text-slate-700">Yeni çalışma yılı aç</p>
          <p className="mt-0.5 text-xs text-slate-500">
            Cari, kasa, banka ve stok kartları en yakın yıldan kopyalanır; bakiyeler gelmez. Bakiyeleri taşımak için önceki yılda ana ekrandaki <b>Devir</b>i kullanın.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <div className="w-32">
              <select aria-label="Yeni yıl" className={inputClass} value={yeni} onChange={(e) => setYeni(Number(e.target.value))}>
                {yeniSecenekler.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
            <Button onClick={() => void sec(yeni)} disabled={!yeniSecenekler.length || aciliyor}>
              {aciliyor ? 'Açılıyor…' : `${yeni} yılını aç`}
            </Button>
          </div>
          {hata && (
            <p role="alert" className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {hata}
            </p>
          )}
        </div>
      </main>
    </div>
  );
}
