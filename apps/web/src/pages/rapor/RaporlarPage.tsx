import { useMemo } from 'react';
import { TarihInput } from '@/components/TarihInput';
import { useSearchParams } from 'react-router-dom';
import { type CariTur } from '@muhasebe/shared';
import { gorunenTurler, useCariTurleri } from '@/data/cariTurleri';
import { PageHeader } from '@/components/PageHeader';
import { Button, bugunISO, formatTarih, inputClass } from '@/components/form';
import { CheckIcon, FileIcon, PrinterIcon } from '@/components/icons';
import { useCariStore } from '@/data/cariStore';
import { useAuth } from '@/auth/AuthContext';
import { bildir } from '@/components/islem/Bildirim';
import { aktifYil, islemTarihi } from '@/data/calismaYili';
import { csvIndir, raporCsv } from './raporBicim';
import { genelDurumRaporu } from './genelDurum';
import { Bolumler, KpiIzgara } from './raporUi';

const BASLIK = 'Genel Durum Raporu';

/** Hızlı seçimler; "Tümü" boş listedir. */


/** Filtreler URL'de tutulur (`?tarih=&turler=musteri,personel`); rapor linki paylaşılabilir. */
function useGenelDurumFiltre(tumTurler: CariTur[]) {
  const [params, setParams] = useSearchParams();
  const tarih = params.get('tarih') ?? islemTarihi();
  const turler = (params.get('turler') ?? '').split(',').filter((t) => tumTurler.includes(t));
  // Tüm türler seçiliyse "Tümü" ile aynıdır.
  const cariTurleri = turler.length === tumTurler.length ? [] : tumTurler.filter((t) => turler.includes(t));
  const ayarla = (degisim: Record<string, string | null>) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        for (const [k, v] of Object.entries(degisim)) {
          if (v) n.set(k, v);
          else n.delete(k);
        }
        return n;
      },
      { replace: true },
    );
  const turleriAyarla = (l: CariTur[]) => ayarla({ turler: l.length && l.length < tumTurler.length ? l.join(',') : null });
  return { tarih, cariTurleri, ayarla, turleriAyarla };
}

export function RaporlarPage() {
  const store = useCariStore();
  const turTanimlari = useCariTurleri();
  const turListesi = useMemo(() => gorunenTurler(turTanimlari.hepsi, new Set(store.cariler.map((c) => c.tur))), [turTanimlari.hepsi, store.cariler]);
  const { tarih, cariTurleri, ayarla, turleriAyarla } = useGenelDurumFiltre(turListesi.map((t) => t.kod));
  const turAnahtari = cariTurleri.join(',');
  const { sonuc } = useMemo(() => genelDurumRaporu(store, { tarih, cariTurleri: turAnahtari ? (turAnahtari.split(',') as CariTur[]) : [] }), [store, tarih, turAnahtari]);

  const turSayisi = useMemo(() => {
    const m = new Map<CariTur, number>();
    for (const c of store.cariler) m.set(c.tur, (m.get(c.tur) ?? 0) + 1);
    return m;
  }, [store.cariler]);

  const turMetni = cariTurleri.length ? cariTurleri.map((t) => turTanimlari.etiket(t)).join(', ') : 'Tümü';
  const altBaslik = `${formatTarih(tarih)} itibarıyla · Cari türleri: ${turMetni}`;

  const turDegistir = (t: CariTur) => turleriAyarla(cariTurleri.includes(t) ? cariTurleri.filter((x) => x !== t) : [...cariTurleri, t]);

  const { kullanici } = useAuth();
  /** Stok bölümündeki "Elle birim fiyat" alanı: seçili çalışma yılına kalıcı yazılır. */
  const stokFiyatiKaydet = (stokId: string, kurus: number | null) => {
    try {
      store.stokRaporFiyatiKaydet(stokId, kurus, kullanici?.adSoyad || kullanici?.eposta);
      bildir(kurus == null ? 'Elle fiyat kaldırıldı; ortalama maliyet kullanılıyor.' : 'Elle birim fiyat kaydedildi.');
    } catch (e) {
      bildir(e instanceof Error ? e.message : 'Kaydedilemedi.', { tur: 'hata' });
    }
  };

  const disaAktar = () => csvIndir(`genel-durum_${tarih}.csv`, raporCsv(`Demo Firma A.Ş. · ${BASLIK}`, `${altBaslik} · Oluşturma ${formatTarih(bugunISO())}`, sonuc));

  return (
    <div className="rapor-sayfa mx-auto max-w-7xl">
      {/* Yazdırma başlığı */}
      <div className="mb-4 hidden border-b border-slate-300 pb-2 print:block">
        <div className="flex items-baseline justify-between text-xs text-slate-500">
          <span>Demo Firma A.Ş. · {aktifYil() ?? ''} Çalışma Yılı</span>
          <span>Oluşturma: {new Date().toLocaleString('tr-TR')}</span>
        </div>
        <h1 className="mt-1 text-xl font-semibold text-slate-900">{BASLIK}</h1>
        <p className="text-xs text-slate-600">{altBaslik}</p>
      </div>

      <div className="print:hidden">
        <PageHeader
          title={BASLIK}
          description="Stok, cari, kasa, banka ve çek durumları ile genel durum özet tablosu; tarih itibarıyla"
          actions={
            <>
              <Button variant="secondary" onClick={disaAktar} title="Excel ile açılabilen CSV dosyası indirir">
                <FileIcon className="size-4" />
                <span>CSV<span className="hidden sm:inline"> (Excel)</span></span>
              </Button>
              <Button variant="secondary" onClick={() => window.print()}>
                <PrinterIcon className="size-4" />
                <span>Yazdır<span className="hidden sm:inline"> / PDF</span></span>
              </Button>
            </>
          }
        />
      </div>

      {/* Filtreler */}
      <section aria-label="Rapor filtreleri" className="mb-5 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-sm sm:p-4 print:hidden">
        <div className="grid gap-4 lg:grid-cols-[12rem_1fr]">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600">Tarih itibarıyla</span>
            <TarihInput className={inputClass} value={tarih} onChange={(e) => e.target.value && ayarla({ tarih: e.target.value })} />
          </label>
          <div className="min-w-0">
            <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3">
              <span className="text-xs font-medium text-slate-600">Rapora dahil edilecek cari türleri</span>
              <span className="text-xs text-slate-400">Birden fazla seçilebilir</span>
            </div>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Cari türleri">
              <button
                type="button"
                aria-pressed={cariTurleri.length === 0}
                onClick={() => turleriAyarla([])}
                className={`rounded-xl px-3 py-1.5 text-sm font-medium transition ${cariTurleri.length === 0 ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
              >
                Tümü
              </button>
              {turListesi.map(({ kod: t, ad }) => {
                const secili = cariTurleri.includes(t);
                return (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={secili}
                    onClick={() => turDegistir(t)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-medium transition ${secili ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                  >
                    {secili && <CheckIcon className="size-3.5" />}
                    {ad}
                    <span className={`text-xs tabular-nums ${secili ? 'text-white/60' : 'text-slate-400'}`}>{turSayisi.get(t) ?? 0}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      <p className="mb-3 text-xs text-slate-500 print:hidden">
        <span className="font-medium text-slate-700">{formatTarih(tarih)} itibarıyla</span> · Cari türleri: {turMetni}
      </p>

      {sonuc.kpiler && <KpiIzgara kpiler={sonuc.kpiler} />}

      <Bolumler bolumler={sonuc.bolumler} girisKaydet={stokFiyatiKaydet} />

      {sonuc.notlar && sonuc.notlar.length > 0 && (
        <aside className="rounded-2xl border border-slate-200/80 bg-slate-50 p-4 text-xs leading-relaxed text-slate-500 print:border-0 print:bg-transparent print:p-0">
          <p className="mb-1 font-semibold text-slate-600">Notlar</p>
          <ul className="list-disc space-y-1 pl-4">
            {sonuc.notlar.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </aside>
      )}
    </div>
  );
}
