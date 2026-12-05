import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { type CariTur } from '@muhasebe/shared';
import { gorunenTurler, useCariTurleri } from '@/data/cariTurleri';
import { PageHeader } from '@/components/PageHeader';
import { Button, bugunISO, formatTarih, inputClass } from '@/components/form';
import { FileIcon, PrinterIcon } from '@/components/icons';
import { useCariStore } from '@/data/cariStore';
import { aktifYil, islemTarihi } from '@/data/calismaYili';
import { csvIndir, raporCsv } from './raporBicim';
import { genelDurumRaporu } from './genelDurum';
import { Bolumler, KpiIzgara } from './raporUi';

const BASLIK = 'Genel Durum Raporu';

/** Hızlı seçimler; "Tümü" boş listedir. */
const HAZIR_SECIMLER: { ad: string; turler: CariTur[] }[] = [
  { ad: 'Tümü', turler: [] },
  { ad: 'Sadece müşteri', turler: ['musteri'] },
  { ad: 'Müşteri + personel', turler: ['musteri', 'personel'] },
  { ad: 'Müşteri + tedarikçi', turler: ['musteri', 'tedarikci'] },
];

const ayniMi = (a: CariTur[], b: CariTur[]) => a.length === b.length && a.every((t) => b.includes(t));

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
  const hazirSecimler = HAZIR_SECIMLER.filter((h) => h.turler.every((t) => turListesi.some((x) => x.kod === t)));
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

  const disaAktar = () => csvIndir(`genel-durum_${tarih}.csv`, raporCsv(`Demo Firma A.Ş. · ${BASLIK}`, `${altBaslik} · Oluşturma ${formatTarih(bugunISO())}`, sonuc));

  return (
    <div className="rapor-sayfa mx-auto max-w-7xl">
      {/* Yazdırma başlığı */}
      <div className="mb-4 hidden border-b border-slate-300 pb-2 print:block">
        <div className="flex items-baseline justify-between text-[11px] text-slate-500">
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
                <span className="hidden sm:inline">Excel (CSV)</span>
              </Button>
              <Button variant="secondary" onClick={() => window.print()}>
                <PrinterIcon className="size-4" />
                <span className="hidden sm:inline">Yazdır / PDF</span>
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
            <input type="date" className={inputClass} value={tarih} onChange={(e) => e.target.value && ayarla({ tarih: e.target.value })} />
          </label>
          <div className="min-w-0">
            <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3">
              <span className="text-xs font-medium text-slate-600">Rapora dahil edilecek cari türleri</span>
              <span className="text-[11px] text-slate-400">Birden fazla seçilebilir; hiçbiri seçili değilse tümü dahil</span>
            </div>
            <div className="-mx-1 mb-2 flex gap-1.5 overflow-x-auto px-1 pb-0.5">
              {hazirSecimler.map((h) => {
                const aktif = ayniMi(h.turler, cariTurleri);
                return (
                  <button
                    key={h.ad}
                    type="button"
                    onClick={() => turleriAyarla(h.turler)}
                    className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition ${aktif ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                  >
                    {h.ad}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Cari türleri">
              {turListesi.map(({ kod: t, ad }) => {
                const secili = cariTurleri.includes(t);
                return (
                  <label
                    key={t}
                    className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-1.5 text-sm transition select-none ${secili ? 'border-brand-300 bg-brand-50 text-brand-800' : 'border-slate-200 text-slate-600 hover:border-slate-300'}`}
                  >
                    <input type="checkbox" className="size-4 rounded border-slate-300 accent-brand-600" checked={secili} onChange={() => turDegistir(t)} />
                    {ad}
                    <span className="text-xs text-slate-400 tabular-nums">{turSayisi.get(t) ?? 0}</span>
                  </label>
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

      <Bolumler bolumler={sonuc.bolumler} />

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
