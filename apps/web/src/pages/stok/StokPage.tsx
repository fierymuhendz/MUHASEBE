import { TarihInput } from '@/components/TarihInput';
import { useMemo, useRef, useState, type RefObject } from 'react';
import { tiklanabilirSatir } from '@/components/tiklanabilirSatir';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  STOK_HAREKET_ETIKET,
  STOK_HAREKET_YON,
  STOK_TURLERI,
  STOK_TUR_ETIKET,
  formatMiktar,
  formatMoney,
  type StokHareketTuru,
  type StokTur,
} from '@muhasebe/shared';
import { PageHeader } from '@/components/PageHeader';
import { Button, formatTarih, inputClass } from '@/components/form';
import { DahaFazlaGoster, useKademeli } from '@/components/islem/KademeliListe';
import { useIslemKisayollari } from '@/components/islem/useIslemKisayollari';
import { Kbd } from '@/components/Kbd';
import { kisayolMetni } from '@/lib/kisayol';
import { KISAYOL } from '@/lib/kisayolHaritasi';
import { ArrowDownLeftIcon, ArrowUpRightIcon, BoxIcon, ChartIcon, PlusIcon, SearchIcon } from '@/components/icons';
import { SatirMenusu, useSilme } from '@/components/silme/SilmeProvider';
import { useCariStore } from '@/data/cariStore';
import { cariAdi, trCompare, trLower } from '../cari/cariUi';
import { StokFormModal } from './forms/StokFormModal';
import { StokHareketTablosu } from './StokHareketTablosu';
import { Chip, Miktar, OzetKutu, STOK_TUR_STIL, StokTurBadge } from './stokUi';

type Sekme = 'kartlar' | 'hareketler';
const HAREKET_TURLERI = Object.keys(STOK_HAREKET_ETIKET) as StokHareketTuru[];

export function StokPage() {
  const [params, setParams] = useSearchParams();
  const sekme: Sekme = params.get('sekme') === 'hareketler' ? 'hareketler' : 'kartlar';
  const store = useCariStore();
  const navigate = useNavigate();
  const [yeniAcik, setYeniAcik] = useState(false);
  const araRef = useRef<HTMLInputElement>(null);

  useIslemKisayollari({
    etkin: !yeniAcik,
    yeni: () => setYeniAcik(true),
    ara: sekme === 'kartlar' ? () => araRef.current?.focus() : undefined,
  });

  const setParam = (k: string, v: string | null) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        if (v) n.set(k, v);
        else n.delete(k);
        return n;
      },
      { replace: true },
    );

  const genel = useMemo(() => {
    let deger = 0;
    let kritik = 0;
    let satis = 0;
    let maliyet = 0;
    for (const s of store.stoklar) {
      const o = store.stokHesabi(s.id).ozet;
      deger += o.deger;
      satis += o.satisTutari - o.satisIadeTutari;
      maliyet += o.satilanMaliyet;
      if (store.stokKritik(s.id)) kritik++;
    }
    return { deger, kritik, satis, kar: satis - maliyet };
  }, [store]);

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="Stok"
        description="Stok kartları, kodlar, giriş-çıkış hareketleri ve stok değeri"
        actions={
          <Button onClick={() => setYeniAcik(true)} title={`Yeni stok kartı (${kisayolMetni(KISAYOL.yeni)})`} aria-keyshortcuts={kisayolMetni(KISAYOL.yeni)}>
            <PlusIcon className="size-4" />
            Yeni stok kartı
            <Kbd kisayol={KISAYOL.yeni} className="hidden pointer-fine:inline-flex" />
          </Button>
        }
      />

      <section aria-label="Stok özeti" className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <OzetKutu icon={<BoxIcon className="size-[18px]" />} tone="bg-brand-50 text-brand-600" label="Stok kartı" value={store.stoklar.length} hint={`${store.stoklar.filter((s) => s.tur === 'hizmet').length} hizmet`} />
        <OzetKutu icon={<ChartIcon className="size-[18px]" />} tone="bg-sky-50 text-sky-600" label="Stok değeri (maliyet)" value={formatMoney(genel.deger)} hint="Ağırlıklı ortalama" />
        <OzetKutu icon={<ArrowUpRightIcon className="size-[18px]" />} tone="bg-emerald-50 text-emerald-600" label="Net satış (KDV hariç)" value={formatMoney(genel.satis)} hint={`Brüt kâr ${formatMoney(genel.kar)}`} />
        <OzetKutu
          icon={<ArrowDownLeftIcon className="size-[18px]" />}
          tone={genel.kritik ? 'bg-amber-50 text-amber-600' : 'bg-slate-100 text-slate-500'}
          label="Kritik seviyede"
          value={`${genel.kritik} kart`}
          hint={
            genel.kritik ? (
              <button type="button" className="font-medium text-amber-700 hover:underline" onClick={() => setParams({ kritik: '1' }, { replace: true })}>
                Listele
              </button>
            ) : (
              'Hepsi yeterli'
            )
          }
        />
      </section>

      <div className="mb-3 inline-flex rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Stok görünümü">
        {(['kartlar', 'hareketler'] as Sekme[]).map((s) => (
          <button
            key={s}
            type="button"
            role="tab"
            aria-selected={sekme === s}
            onClick={() => setParams(s === 'kartlar' ? {} : { sekme: s }, { replace: true })}
            className={`rounded-lg px-4 py-1.5 text-sm font-medium transition ${sekme === s ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
          >
            {s === 'kartlar' ? 'Stok kartları' : 'Stok hareketleri'}
          </button>
        ))}
      </div>

      {sekme === 'kartlar' ? <KartListesi params={params} setParam={setParam} araRef={araRef} /> : <HareketListesi params={params} setParam={setParam} />}

      <StokFormModal open={yeniAcik} onClose={() => setYeniAcik(false)} onSaved={(s) => navigate(`/stok/${s.id}`)} />
    </div>
  );
}

type ParamProps = { params: URLSearchParams; setParam: (k: string, v: string | null) => void };

/* ------------------------------------------------------------------ */
/* Stok kartları                                                        */
/* ------------------------------------------------------------------ */

function KartListesi({ params, setParam, araRef }: ParamProps & { araRef: RefObject<HTMLInputElement | null> }) {
  const store = useCariStore();
  const silme = useSilme();
  const navigate = useNavigate();
  const q = params.get('q') ?? '';
  const tur = (params.get('tur') as StokTur | null) ?? 'hepsi';
  const kritik = params.get('kritik') === '1';
  const grup = params.get('grup') ?? '';

  const gruplar = useMemo(() => [...new Set(store.stoklar.map((s) => s.grup).filter(Boolean) as string[])].sort(trCompare), [store.stoklar]);

  const liste = useMemo(() => {
    const ql = trLower(q.trim());
    return store.stoklar
      .filter(
        (s) =>
          (tur === 'hepsi' || s.tur === tur) &&
          (!grup || s.grup === grup) &&
          (!kritik || store.stokKritik(s.id)) &&
          (!ql || trLower(s.ad).includes(ql) || trLower(s.kod).includes(ql) || (s.barkod ?? '').includes(ql)),
      )
      .sort((a, b) => a.kod.localeCompare(b.kod, 'tr-TR', { numeric: true }));
  }, [store, q, tur, grup, kritik]);

  const kademeli = useKademeli(liste, `${q}|${tur}|${kritik}|${grup}`);
  const toplamDeger = liste.reduce((t, s) => t + store.stokHesabi(s.id).ozet.deger, 0);

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
      <div className="space-y-3 border-b border-slate-100 p-4">
        <div className="flex flex-col gap-2 md:flex-row">
          <label className="relative block min-w-0 flex-1">
            <span className="sr-only">Stok ara</span>
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
            <input ref={araRef} aria-keyshortcuts="/" type="search" value={q} onChange={(e) => setParam('q', e.target.value || null)} placeholder="Stok adı, kodu veya barkod ile ara…" className={`${inputClass} pl-9`} />
          </label>
          <select aria-label="Stok grubu" className={`${inputClass} md:w-48`} value={grup} onChange={(e) => setParam('grup', e.target.value || null)}>
            <option value="">Tüm gruplar</option>
            {gruplar.map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
          <label className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-700">
            <input type="checkbox" className="size-4 accent-amber-500" checked={kritik} onChange={(e) => setParam('kritik', e.target.checked ? '1' : null)} />
            Yalnız kritik
          </label>
        </div>
        <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-0.5" role="tablist" aria-label="Stok türü">
          <Chip aktif={tur === 'hepsi'} onClick={() => setParam('tur', null)} label="Tümü" sayi={store.stoklar.length} />
          {STOK_TURLERI.map((t) => (
            <Chip key={t} aktif={tur === t} onClick={() => setParam('tur', t)} label={STOK_TUR_ETIKET[t]} sayi={store.stoklar.filter((s) => s.tur === t).length} dot={STOK_TUR_STIL[t].dot} />
          ))}
        </div>
      </div>

      {liste.length === 0 ? (
        <Bos mesaj="Aramanıza uygun stok kartı bulunamadı" />
      ) : (
        <>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-sm">
              <thead className="bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                <tr>
                  <th className="py-2.5 pl-4 font-medium">Kod</th>
                  <th className="px-3 py-2.5 font-medium">Stok adı</th>
                  <th className="hidden px-3 py-2.5 font-medium xl:table-cell">Tür</th>
                  <th className="px-3 py-2.5 font-medium">KDV</th>
                  <th className="hidden px-3 py-2.5 text-right font-medium lg:table-cell">Alış</th>
                  <th className="px-3 py-2.5 text-right font-medium">Satış</th>
                  <th className="hidden px-3 py-2.5 text-right font-medium lg:table-cell">Giriş</th>
                  <th className="hidden px-3 py-2.5 text-right font-medium lg:table-cell">Çıkış</th>
                  <th className="px-3 py-2.5 text-right font-medium">Kalan</th>
                  <th className="py-2.5 pr-1 text-right font-medium">Stok değeri</th>
                  <th className="w-12" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {kademeli.parca.map((s) => {
                  const o = store.stokHesabi(s.id).ozet;
                  const hizmet = s.tur === 'hizmet';
                  const kr = store.stokKritik(s.id);
                  return (
                    <tr key={s.id} {...tiklanabilirSatir(() => navigate(`/stok/${s.id}`), silme.hedef({ tur: 'stok', id: s.id }))} className="group cursor-pointer hover:bg-brand-50/40">
                      <td className="py-2.5 pl-4 font-mono text-xs text-slate-500">{s.kod}</td>
                      <td className="px-3 py-2.5">
                        <Link to={`/stok/${s.id}`} onClick={(e) => e.stopPropagation()} className="block font-medium text-slate-900 group-hover:text-brand-700">
                          {s.ad}
                        </Link>
                        <span className="text-xs text-slate-400">
                          {s.grup ?? '—'} · {s.birim}
                        </span>
                      </td>
                      <td className="hidden px-3 py-2.5 xl:table-cell">
                        <StokTurBadge tur={s.tur} />
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">%{s.kdvOrani}</td>
                      <td className="hidden px-3 py-2.5 text-right text-slate-600 tabular-nums lg:table-cell">{s.alisFiyati ? formatMoney(s.alisFiyati) : '—'}</td>
                      <td className="px-3 py-2.5 text-right text-slate-900 tabular-nums">{formatMoney(s.satisFiyati)}</td>
                      <td className="hidden px-3 py-2.5 text-right text-emerald-700 lg:table-cell">{hizmet ? '—' : <Miktar m={o.girisMiktar} />}</td>
                      <td className="hidden px-3 py-2.5 text-right text-rose-700 lg:table-cell">{hizmet ? '—' : <Miktar m={o.cikisMiktar} />}</td>
                      <td className="px-3 py-2.5 text-right font-semibold">
                        {hizmet ? (
                          <span className="text-xs font-normal text-slate-400">Takip yok</span>
                        ) : (
                          <span className={kr ? 'text-amber-600' : 'text-slate-900'}>
                            {kr && <span className="mr-1 rounded bg-amber-100 px-1 text-xs font-semibold">KRİTİK</span>}
                            {formatMiktar(o.kalan)} <span className="text-xs font-normal text-slate-400">{s.birim}</span>
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pr-1 text-right font-medium text-slate-900 tabular-nums">{hizmet ? '—' : formatMoney(o.deger)}</td>
                      <td className="py-2.5 pr-2 text-right">
                        <SatirMenusu hedef={{ tur: 'stok', id: s.id }} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="border-t border-slate-200 bg-slate-50/70 text-sm">
                <tr>
                  <td colSpan={11} className="py-2.5 pr-4 text-right text-slate-600">
                    {liste.length} kart · toplam stok değeri <span className="ml-1 font-semibold text-slate-900 tabular-nums">{formatMoney(toplamDeger)}</span>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
          <ul className="divide-y divide-slate-100 md:hidden">
            {kademeli.parca.map((s) => {
              const o = store.stokHesabi(s.id).ozet;
              const kr = store.stokKritik(s.id);
              return (
                <li key={s.id} {...silme.hedef({ tur: 'stok', id: s.id })} className="flex items-center gap-1 pr-2">
                  <Link to={`/stok/${s.id}`} className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-4 active:bg-slate-50">
                    <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${kr ? 'bg-amber-50 text-amber-600' : 'bg-slate-100 text-slate-500'}`}>
                      <BoxIcon className="size-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-900">{s.ad}</p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        <span className="font-mono">{s.kod}</span> · {formatMoney(s.satisFiyati)}
                      </p>
                    </div>
                    <div className="text-right">
                      {s.tur === 'hizmet' ? (
                        <p className="text-xs text-slate-400">Hizmet</p>
                      ) : (
                        <>
                          <p className={`text-sm font-semibold tabular-nums ${kr ? 'text-amber-600' : 'text-slate-900'}`}>
                            {formatMiktar(o.kalan)} <span className="text-xs font-normal text-slate-400">{s.birim}</span>
                          </p>
                          <p className="text-xs text-slate-500 tabular-nums">{formatMoney(o.deger)}</p>
                        </>
                      )}
                    </div>
                  </Link>
                  <SatirMenusu hedef={{ tur: 'stok', id: s.id }} />
                </li>
              );
            })}
          </ul>
          <DahaFazlaGoster kalan={kademeli.kalan} onClick={kademeli.dahaFazla} />
        </>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Stok hareketleri (cari / stok / tür / tarih filtreli)                */
/* ------------------------------------------------------------------ */

function HareketListesi({ params, setParam }: ParamProps) {
  const store = useCariStore();
  const cariId = params.get('cari') ?? '';
  const stokId = params.get('stok') ?? '';
  const tur = (params.get('tur') as StokHareketTuru | null) ?? '';
  const yon = params.get('yon') ?? '';
  const bas = params.get('bas') ?? '';
  const bit = params.get('bit') ?? '';

  // Yalnızca stok hareketi olan cariler listelenir.
  const cariler = useMemo(() => {
    const ids = new Set(store.stokHareketleri.map((h) => h.cariId).filter(Boolean) as string[]);
    return store.cariler.filter((c) => ids.has(c.id)).sort((a, b) => trCompare(cariAdi(a), cariAdi(b)));
  }, [store]);
  const stoklar = useMemo(() => store.stoklar.filter((s) => s.tur !== 'hizmet').sort((a, b) => a.kod.localeCompare(b.kod, 'tr-TR', { numeric: true })), [store.stoklar]);

  const liste = useMemo(
    () =>
      store.stokHareketleri
        .filter(
          (h) =>
            (!cariId || h.cariId === cariId) &&
            (!stokId || h.stokId === stokId) &&
            (!tur || h.hareketTuru === tur) &&
            (!yon || STOK_HAREKET_YON[h.hareketTuru] === yon) &&
            (!bas || h.tarih >= bas) &&
            (!bit || h.tarih <= bit),
        )
        .sort((a, b) => b.tarih.localeCompare(a.tarih) || b.belgeNo.localeCompare(a.belgeNo)),
    [store.stokHareketleri, cariId, stokId, tur, yon, bas, bit],
  );

  const toplam = useMemo(() => {
    let girisTutar = 0;
    let cikisTutar = 0;
    let girisMiktar = 0;
    let cikisMiktar = 0;
    for (const h of liste) {
      if (STOK_HAREKET_YON[h.hareketTuru] === 'giris') {
        girisTutar += h.tutar;
        girisMiktar += h.miktar;
      } else {
        cikisTutar += h.tutar;
        cikisMiktar += h.miktar;
      }
    }
    const birimler = new Set(liste.map((h) => store.stokById(h.stokId)?.birim));
    return { girisTutar, cikisTutar, girisMiktar, cikisMiktar, birim: birimler.size === 1 ? [...birimler][0] : undefined };
  }, [liste, store]);

  /** Cari seçiliyse: o cariyle yapılan stok bazında özet. */
  const cariOzet = useMemo(() => {
    if (!cariId) return [];
    const m = new Map<string, { alinan: number; satilan: number; iade: number; alisTutar: number; satisTutar: number }>();
    for (const h of liste) {
      const x = m.get(h.stokId) ?? { alinan: 0, satilan: 0, iade: 0, alisTutar: 0, satisTutar: 0 };
      if (h.hareketTuru === 'alis' || h.hareketTuru === 'mustahsil') {
        x.alinan += h.miktar;
        x.alisTutar += h.tutar;
      } else if (h.hareketTuru === 'satis') {
        x.satilan += h.miktar;
        x.satisTutar += h.tutar;
      } else if (h.hareketTuru === 'satis-iade') {
        x.iade += h.miktar;
        x.satisTutar -= h.tutar;
      } else if (h.hareketTuru === 'alis-iade') {
        x.iade += h.miktar;
        x.alisTutar -= h.tutar;
      }
      m.set(h.stokId, x);
    }
    return [...m.entries()].map(([id, v]) => ({ stok: store.stokById(id), ...v })).sort((a, b) => (a.stok?.kod ?? '').localeCompare(b.stok?.kod ?? '', 'tr-TR', { numeric: true }));
  }, [cariId, liste, store]);

  const secilenCari = store.cariById(cariId);
  const filtreVar = cariId || stokId || tur || yon || bas || bit;

  return (
    <div className="space-y-4">
      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <div className="grid grid-cols-2 gap-2 border-b border-slate-100 p-4 lg:grid-cols-6">
          <select aria-label="Cariye göre filtrele" className={`${inputClass} col-span-2`} value={cariId} onChange={(e) => setParam('cari', e.target.value || null)}>
            <option value="">Tüm cariler</option>
            {cariler.map((c) => (
              <option key={c.id} value={c.id}>
                {c.kod} · {cariAdi(c)}
              </option>
            ))}
          </select>
          <select aria-label="Stoka göre filtrele" className={`${inputClass} col-span-2`} value={stokId} onChange={(e) => setParam('stok', e.target.value || null)}>
            <option value="">Tüm stoklar</option>
            {stoklar.map((s) => (
              <option key={s.id} value={s.id}>
                {s.kod} · {s.ad}
              </option>
            ))}
          </select>
          <select aria-label="Hareket türü" className={inputClass} value={tur} onChange={(e) => setParam('tur', e.target.value || null)}>
            <option value="">Tüm hareketler</option>
            {HAREKET_TURLERI.map((t) => (
              <option key={t} value={t}>
                {STOK_HAREKET_ETIKET[t]}
              </option>
            ))}
          </select>
          <select aria-label="Yön" className={inputClass} value={yon} onChange={(e) => setParam('yon', e.target.value || null)}>
            <option value="">Giriş + çıkış</option>
            <option value="giris">Yalnız giriş</option>
            <option value="cikis">Yalnız çıkış</option>
          </select>
          <label className="col-span-1 lg:col-span-1">
            <span className="mb-1 block text-xs font-medium text-slate-500">Başlangıç</span>
            <TarihInput className={inputClass} value={bas} onChange={(e) => setParam('bas', e.target.value || null)} />
          </label>
          <label className="col-span-1 lg:col-span-1">
            <span className="mb-1 block text-xs font-medium text-slate-500">Bitiş</span>
            <TarihInput className={inputClass} value={bit} onChange={(e) => setParam('bit', e.target.value || null)} />
          </label>
          {filtreVar && (
            <div className="col-span-2 flex items-end lg:col-span-4">
              <button
                type="button"
                className="pb-2 text-sm font-medium text-brand-600 hover:underline"
                onClick={() => ['cari', 'stok', 'tur', 'yon', 'bas', 'bit'].forEach((k) => setParam(k, null))}
              >
                Filtreleri temizle
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 divide-x divide-slate-100 border-b border-slate-100 text-center sm:grid-cols-4">
          <Toplam label="Giriş miktarı" value={toplam.birim ? `${formatMiktar(toplam.girisMiktar)} ${toplam.birim}` : '—'} tone="text-emerald-700" />
          <Toplam label="Çıkış miktarı" value={toplam.birim ? `${formatMiktar(toplam.cikisMiktar)} ${toplam.birim}` : '—'} tone="text-rose-700" />
          <Toplam label="Giriş tutarı" value={formatMoney(toplam.girisTutar)} tone="text-emerald-700" />
          <Toplam label="Çıkış tutarı" value={formatMoney(toplam.cikisTutar)} tone="text-rose-700" />
        </div>
        {!toplam.birim && liste.length > 0 && <p className="border-b border-slate-100 px-4 py-1.5 text-xs text-slate-400">Farklı birimler toplanmaz; miktar toplamı için tek bir stok seçin.</p>}

        {liste.length === 0 ? <Bos mesaj="Filtreye uygun stok hareketi yok" /> : <StokHareketTablosu satirlar={liste} />}
      </section>

      {secilenCari && cariOzet.length > 0 && (
        <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">{cariAdi(secilenCari)} · stok özeti</h2>
              <p className="text-xs text-slate-500">
                Bu cariyle yapılan alış/satış miktarları ve net tutarları (KDV hariç){bas || bit ? ` · ${formatTarih(bas) || '…'} – ${formatTarih(bit) || '…'}` : ''}
              </p>
            </div>
            <Link to={`/cari/${secilenCari.id}`} className="text-sm font-medium text-brand-600 hover:underline">
              Cari kartı →
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                <tr>
                  <th className="py-2.5 pl-4 font-medium">Stok</th>
                  <th className="px-3 py-2.5 text-right font-medium">Alınan</th>
                  <th className="px-3 py-2.5 text-right font-medium">Satılan</th>
                  <th className="px-3 py-2.5 text-right font-medium">İade</th>
                  <th className="px-3 py-2.5 text-right font-medium">Net alış</th>
                  <th className="py-2.5 pr-4 text-right font-medium">Net satış</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {cariOzet.map((x) => (
                  <tr key={x.stok?.id}>
                    <td className="py-2.5 pl-4">
                      <Link to={`/stok/${x.stok?.id}`} className="font-medium text-slate-900 hover:text-brand-700">
                        {x.stok?.ad}
                      </Link>
                      <span className="ml-2 font-mono text-xs text-slate-400">{x.stok?.kod}</span>
                    </td>
                    <td className="px-3 py-2.5 text-right text-emerald-700">
                      <Miktar m={x.alinan} birim={x.stok?.birim} />
                    </td>
                    <td className="px-3 py-2.5 text-right text-rose-700">
                      <Miktar m={x.satilan} birim={x.stok?.birim} />
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-600">
                      <Miktar m={x.iade} birim={x.stok?.birim} />
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{x.alisTutar ? formatMoney(x.alisTutar) : '—'}</td>
                    <td className="py-2.5 pr-4 text-right font-medium tabular-nums">{x.satisTutar ? formatMoney(x.satisTutar) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

function Toplam({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <div className="px-3 py-2.5">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className={`text-sm font-semibold tabular-nums ${tone}`}>{value}</p>
    </div>
  );
}

function Bos({ mesaj }: { mesaj: string }) {
  return (
    <div className="grid place-items-center gap-2 px-6 py-16 text-center">
      <span className="grid size-12 place-items-center rounded-2xl bg-slate-100 text-slate-400">
        <SearchIcon className="size-6" />
      </span>
      <p className="font-medium text-slate-700">{mesaj}</p>
    </div>
  );
}
