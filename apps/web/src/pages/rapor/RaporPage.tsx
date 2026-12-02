import { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CARI_TURLERI, CARI_TUR_ETIKET, STOK_TURLERI, STOK_TUR_ETIKET } from '@muhasebe/shared';
import { PageHeader } from '@/components/PageHeader';
import { Button, bugunISO, formatTarih, inputClass } from '@/components/form';
import { ArrowLeftIcon, FileIcon, PrinterIcon } from '@/components/icons';
import { useCariStore } from '@/data/cariStore';
import { NotFoundPage } from '../NotFoundPage';
import { cariAdi } from '../cari/cariUi';
import { csvIndir, raporCsv } from './raporBicim';
import { RAPOR_GRUP_ETIKET, type FiltreAlan } from './raporModel';
import { GENEL_RAPOR_ID, raporBul } from './raporTanim';
import { Bolumler, KpiIzgara, useRaporFiltre } from './raporUi';
import { aktifYil, islemTarihi } from '@/data/calismaYili';

/** Hazır dönemler (bugüne göre). */
function hazirDonemler(bugun: string) {
  const [y, m] = bugun.split('-').map(Number) as [number, number];
  const iso = (yy: number, mm: number, dd: number) => bugunISO(new Date(yy, mm - 1, dd));
  const ceyrekBas = Math.floor((m - 1) / 3) * 3 + 1;
  return [
    { ad: 'Bu ay', bas: iso(y, m, 1), bit: iso(y, m + 1, 0) },
    { ad: 'Geçen ay', bas: iso(y, m - 1, 1), bit: iso(y, m, 0) },
    { ad: 'Bu çeyrek', bas: iso(y, ceyrekBas, 1), bit: iso(y, ceyrekBas + 3, 0) },
    { ad: 'Bu yıl', bas: `${y}-01-01`, bit: `${y}-12-31` },
  ];
}

export function RaporPage() {
  const { id } = useParams();
  const rapor = raporBul(id);
  const store = useCariStore();
  const { filtre, ayarla } = useRaporFiltre();

  const sonuc = useMemo(() => (rapor ? rapor.hesapla(store, filtre) : null), [rapor, store, filtre]);

  if (!rapor || !sonuc) return <NotFoundPage />;

  const itibariyle = rapor.tarih === 'itibariyle';
  const donemMetni = itibariyle ? `${formatTarih(filtre.bit)} itibarıyla` : `${formatTarih(filtre.bas)} – ${formatTarih(filtre.bit)}`;
  const seciliCari = store.cariById(filtre.cariId);
  const seciliStok = store.stokById(filtre.stokId);
  const filtreOzeti = [
    seciliCari && `Cari: ${cariAdi(seciliCari)}`,
    filtre.cariTur && rapor.filtreler.includes('cariTur') && `Cari türü: ${CARI_TUR_ETIKET[filtre.cariTur]}`,
    rapor.filtreler.includes('kasa') && filtre.kasaId && `Kasa: ${store.kasaById(filtre.kasaId)?.ad}`,
    rapor.filtreler.includes('banka') && filtre.bankaId && `Banka: ${store.bankaById(filtre.bankaId)?.ad}`,
    seciliStok && rapor.filtreler.includes('stok') && `Stok: ${seciliStok.ad}`,
    filtre.stokTur && rapor.filtreler.includes('stokTur') && `Stok türü: ${STOK_TUR_ETIKET[filtre.stokTur]}`,
    rapor.filtreler.includes('taraf') && (filtre.taraf === 'borc' ? 'Borçlarımız' : 'Alacaklarımız'),
  ].filter(Boolean) as string[];
  const altBaslik = [donemMetni, ...filtreOzeti].join(' · ');

  const disaAktar = () => {
    const ad = `${rapor.id}_${itibariyle ? filtre.bit : `${filtre.bas}_${filtre.bit}`}.csv`;
    csvIndir(ad, raporCsv(`Demo Firma A.Ş. · ${rapor.baslik}`, `${altBaslik} · Oluşturma ${formatTarih(bugunISO())}`, sonuc));
  };

  const var_ = (a: FiltreAlan) => rapor.filtreler.includes(a);
  const genel = rapor.id === GENEL_RAPOR_ID;
  const kisimlar = genel ? sonuc.bolumler.map((b, i) => ({ b, i })).filter(({ b }, j, arr) => j === 0 || arr[j - 1]!.b.kisim !== b.kisim) : [];

  return (
    <div className="rapor-sayfa mx-auto max-w-7xl">
      <Link to="/raporlar" className="mb-3 inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800 print:hidden">
        <ArrowLeftIcon className="size-4" />
        Raporlar · {RAPOR_GRUP_ETIKET[rapor.grup].baslik}
      </Link>

      {/* Yazdırma başlığı */}
      <div className="mb-4 hidden border-b border-slate-300 pb-2 print:block">
        <div className="flex items-baseline justify-between text-[11px] text-slate-500">
          <span>Demo Firma A.Ş. · {aktifYil() ?? ''} Çalışma Yılı</span>
          <span>Oluşturma: {formatTarih(bugunISO())}</span>
        </div>
        <h1 className="mt-1 text-xl font-semibold text-slate-900">{rapor.baslik}</h1>
        <p className="text-xs text-slate-600">{altBaslik}</p>
      </div>

      <div className="print:hidden">
        <PageHeader
          title={rapor.baslik}
          description={rapor.aciklama}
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

      {/* Filtre çubuğu */}
      <section aria-label="Rapor filtreleri" className="mb-5 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-sm sm:p-4 print:hidden">
        {rapor.tarih === 'aralik' && (
          <div className="-mx-1 mb-3 flex gap-1.5 overflow-x-auto px-1 pb-0.5">
            {hazirDonemler(islemTarihi()).map((d) => {
              const aktif = filtre.bas === d.bas && filtre.bit === d.bit;
              return (
                <button
                  key={d.ad}
                  type="button"
                  onClick={() => ayarla({ bas: d.bas, bit: d.bit })}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition ${aktif ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                >
                  {d.ad}
                </button>
              );
            })}
          </div>
        )}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {rapor.tarih === 'aralik' && (
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-600">Başlangıç</span>
              <input type="date" className={inputClass} value={filtre.bas} max={filtre.bit} onChange={(e) => e.target.value && ayarla({ bas: e.target.value })} />
            </label>
          )}
          {rapor.tarih !== 'yok' && (
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-600">{itibariyle ? 'Tarih itibarıyla' : 'Bitiş'}</span>
              <input type="date" className={inputClass} value={filtre.bit} min={itibariyle ? undefined : filtre.bas} onChange={(e) => e.target.value && ayarla({ bit: e.target.value })} />
            </label>
          )}
          {var_('cari') && (
            <Secim etiket="Cari" deger={filtre.cariId} onChange={(v) => ayarla({ cari: v })} bos="Tüm cariler" genis>
              {[...store.cariler]
                .sort((a, b) => a.kod.localeCompare(b.kod, 'tr-TR', { numeric: true }))
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.kod} · {cariAdi(c)}
                  </option>
                ))}
            </Secim>
          )}
          {var_('cariTur') && (
            <Secim etiket="Cari türü" deger={filtre.cariTur} onChange={(v) => ayarla({ cariTur: v })} bos="Tüm türler">
              {CARI_TURLERI.map((t) => (
                <option key={t} value={t}>
                  {CARI_TUR_ETIKET[t]}
                </option>
              ))}
            </Secim>
          )}
          {var_('kasa') && (
            <Secim etiket="Kasa" deger={filtre.kasaId} onChange={(v) => ayarla({ kasa: v })} bos="Tüm kasalar">
              {store.kasalar.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.kod} · {k.ad}
                </option>
              ))}
            </Secim>
          )}
          {var_('banka') && (
            <Secim etiket="Banka hesabı" deger={filtre.bankaId} onChange={(v) => ayarla({ banka: v })} bos="Tüm hesaplar" genis>
              {store.bankaHesaplari.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.kod} · {b.ad}
                </option>
              ))}
            </Secim>
          )}
          {var_('stok') && (
            <Secim etiket="Stok" deger={filtre.stokId} onChange={(v) => ayarla({ stok: v })} bos="Tüm stoklar" genis>
              {[...store.stoklar]
                .sort((a, b) => a.kod.localeCompare(b.kod, 'tr-TR', { numeric: true }))
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.kod} · {s.ad}
                  </option>
                ))}
            </Secim>
          )}
          {var_('stokTur') && (
            <Secim etiket="Stok türü" deger={filtre.stokTur} onChange={(v) => ayarla({ stokTur: v })} bos="Tüm türler">
              {STOK_TURLERI.map((t) => (
                <option key={t} value={t}>
                  {STOK_TUR_ETIKET[t]}
                </option>
              ))}
            </Secim>
          )}
          {var_('taraf') && (
            <Secim etiket="Taraf" deger={filtre.taraf} onChange={(v) => ayarla({ taraf: v === 'borc' ? 'borc' : null })}>
              <option value="alacak">Alacaklarımız (borçlu cariler)</option>
              <option value="borc">Borçlarımız (alacaklı cariler)</option>
            </Secim>
          )}
          {var_('sadeceBakiyeli') && (
            <label className="flex items-end gap-2 pb-2 text-sm text-slate-600">
              <input type="checkbox" className="size-4 rounded border-slate-300 accent-brand-600" checked={!filtre.sadeceBakiyeli} onChange={(e) => ayarla({ tumu: e.target.checked ? '1' : null })} />
              Hareketsizleri de göster
            </label>
          )}
        </div>
      </section>

      <p className="mb-3 text-xs text-slate-500 print:hidden">
        <span className="font-medium text-slate-700">{donemMetni}</span>
        {filtreOzeti.length > 0 && ` · ${filtreOzeti.join(' · ')}`}
      </p>

      {sonuc.kpiler && sonuc.kpiler.length > 0 && <KpiIzgara kpiler={sonuc.kpiler} />}

      {genel && (
        <nav aria-label="İçindekiler" className="mb-5 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm print:hidden">
          <p className="mb-2 text-xs font-semibold tracking-wide text-slate-400 uppercase">İçindekiler</p>
          <ol className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2 lg:grid-cols-3">
            {kisimlar.map(({ b, i }) => (
              <li key={i}>
                <a href={`#kisim-${i}`} className="text-brand-700 hover:underline">
                  {b.kisim}
                </a>
                <span className="text-slate-400"> · {sonuc.bolumler.filter((x) => x.kisim === b.kisim).length} tablo</span>
              </li>
            ))}
          </ol>
        </nav>
      )}

      {sonuc.bolumler.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-12 text-center text-sm text-slate-500">Seçilen filtrelerle gösterilecek kayıt yok.</div>
      ) : (
        <Bolumler bolumler={sonuc.bolumler} />
      )}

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

function Secim({ etiket, deger, onChange, bos, genis, children }: { etiket: string; deger: string; onChange: (v: string) => void; bos?: string; genis?: boolean; children: React.ReactNode }) {
  return (
    <label className={`block min-w-0 ${genis ? 'col-span-2' : ''}`}>
      <span className="mb-1 block text-xs font-medium text-slate-600">{etiket}</span>
      <select className={inputClass} value={deger} onChange={(e) => onChange(e.target.value)}>
        {bos && <option value="">{bos}</option>}
        {children}
      </select>
    </label>
  );
}
