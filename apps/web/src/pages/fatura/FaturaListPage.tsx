import { useYeniParam } from '@/lib/yeniParam';
import { BosDurum } from '@/components/BosDurum';
import { useMemo, useRef, useState } from 'react';
import { tiklanabilirSatir } from '@/components/tiklanabilirSatir';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CARI_ISLEM_ETIKET, FATURA_TARAF, FATURA_TURLERI, faturaOdemeTipi, formatMoney, type Fatura, type FaturaTuru } from '@muhasebe/shared';
import { PageHeader } from '@/components/PageHeader';
import { Button, formatTarih, inputClass } from '@/components/form';
import { DahaFazlaGoster, useKademeli } from '@/components/islem/KademeliListe';
import { useIslemKisayollari } from '@/components/islem/useIslemKisayollari';
import { Kbd } from '@/components/Kbd';
import { kisayolMetni } from '@/lib/kisayol';
import { KISAYOL } from '@/lib/kisayolHaritasi';
import { ArrowDownLeftIcon, ArrowUpRightIcon, CloseIcon, InvoiceIcon, PercentIcon, PlusIcon, SearchIcon, SortIcon } from '@/components/icons';
import { BelgeIsareti, SatirMenusu, useSilme } from '@/components/silme/SilmeProvider';
import { useCariStore } from '@/data/cariStore';
import { IslemSimge, cariAdi, trCompare, trLower } from '../cari/cariUi';
import { FaturaModal } from '../cari/forms/FaturaModal';
import { Chip, OzetKutu } from '../stok/stokUi';
import { FATURA_STIL, FaturaTurBadge, belgeNoKarsilastir, faturaOdemeEtiketi, faturaTaraf } from './faturaUi';

type SiraAlan = 'tarih' | 'no' | 'tutar';
type SiraYon = 'artan' | 'azalan';

const SIRA_SECENEKLERI: { v: `${SiraAlan}-${SiraYon}`; l: string }[] = [
  { v: 'tarih-azalan', l: 'Tarih (yeni → eski)' },
  { v: 'tarih-artan', l: 'Tarih (eski → yeni)' },
  { v: 'no-artan', l: 'Fatura no (A → Z)' },
  { v: 'no-azalan', l: 'Fatura no (Z → A)' },
  { v: 'tutar-azalan', l: 'Tutar (büyük → küçük)' },
  { v: 'tutar-artan', l: 'Tutar (küçük → büyük)' },
];

/** Carisiz perakende faturalar için cari filtresi değeri. */
const PERAKENDE = 'perakende';

export function FaturaListPage() {
  const store = useCariStore();
  const silme = useSilme();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [yeni, setYeni] = useState<FaturaTuru | null>(null);
  useYeniParam((d) => setYeni((FATURA_TURLERI as string[]).includes(d) ? (d as FaturaTuru) : 'satis-faturasi'));
  const araRef = useRef<HTMLInputElement>(null);

  const tur = (FATURA_TURLERI as string[]).includes(params.get('tur') ?? '') ? (params.get('tur') as FaturaTuru) : null;
  const cariFiltre = params.get('cari') ?? '';
  const q = params.get('q') ?? '';
  const alan: SiraAlan = (['tarih', 'no', 'tutar'] as const).find((a) => a === params.get('sirala')) ?? 'tarih';
  const yon: SiraYon = params.get('yon') === 'artan' ? 'artan' : params.get('yon') === 'azalan' ? 'azalan' : alan === 'no' ? 'artan' : 'azalan';

  const setParam = (degisim: Record<string, string | null>) =>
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

  function siralaTikla(a: SiraAlan) {
    if (a === alan) setParam({ sirala: a, yon: yon === 'artan' ? 'azalan' : 'artan' });
    else setParam({ sirala: a, yon: a === 'no' ? 'artan' : 'azalan' });
  }

  /** Faturası olan cari kartlar (filtre listesi). */
  const filtreCarileri = useMemo(() => {
    const ids = new Set(store.faturalar.map((f) => f.cariId).filter(Boolean) as string[]);
    return store.cariler.filter((c) => ids.has(c.id)).sort((a, b) => trCompare(cariAdi(a), cariAdi(b)));
  }, [store.faturalar, store.cariler]);
  const carisizVar = store.faturalar.some((f) => !f.cariId);
  const seciliCari = cariFiltre && cariFiltre !== PERAKENDE ? store.cariById(cariFiltre) : undefined;

  /** Tür sekmesi hariç tüm filtreler uygulanmış liste (sekme sayıları bundan). */
  const turHaric = useMemo(() => {
    const s = trLower(q.trim());
    return store.faturalar.filter((f) => {
      if (cariFiltre === PERAKENDE ? !!f.cariId : cariFiltre && f.cariId !== cariFiltre) return false;
      if (!s) return true;
      const t = faturaTaraf(f, store.cariById);
      return trLower(`${f.belgeNo} ${f.iadeFaturaNo ?? ''} ${t.ad} ${t.alt} ${f.aciklama} ${f.satirlar.map((x) => x.aciklama).join(' ')}`).includes(s);
    });
  }, [store, q, cariFiltre]);

  const liste = useMemo(() => {
    const l = tur ? turHaric.filter((f) => f.tur === tur) : turHaric.slice();
    const k = yon === 'artan' ? 1 : -1;
    return l.sort((a, b) => {
      const fark =
        alan === 'no'
          ? belgeNoKarsilastir(a.belgeNo, b.belgeNo)
          : alan === 'tutar'
            ? a.toplam.genelToplam - b.toplam.genelToplam
            : a.tarih.localeCompare(b.tarih) || belgeNoKarsilastir(a.belgeNo, b.belgeNo);
      return fark * k;
    });
  }, [turHaric, tur, alan, yon]);

  const ozet = useMemo(() => {
    let satis = 0;
    let alis = 0;
    let kdv = 0;
    for (const f of liste) {
      const { taraf, iade } = FATURA_TARAF[f.tur];
      const isaret = iade ? -1 : 1;
      if (taraf === 'satis') {
        satis += isaret * f.toplam.genelToplam;
        kdv += isaret * f.toplam.kdvToplam;
      } else {
        alis += isaret * f.toplam.genelToplam;
        kdv -= isaret * f.toplam.kdvToplam;
      }
    }
    return { satis, alis, kdv };
  }, [liste]);

  const filtreVar = !!(q || cariFiltre || tur);
  const kademeli = useKademeli(liste, `${q}|${cariFiltre}|${tur}|${alan}${yon}`);

  useIslemKisayollari<'perakende'>({
    etkin: !yeni,
    islemler: { perakende: KISAYOL.perakendeSatis },
    islemAc: () => setYeni('perakende-satis-faturasi'),
    yeni: () => setYeni(tur ?? 'satis-faturasi'),
    ara: () => araRef.current?.focus(),
  });

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="Faturalar"
        description="Satış, alış, iade, perakende faturaları ve müstahsil makbuzları"
        actions={
          <>
            <Button variant="secondary" onClick={() => setYeni('perakende-satis-faturasi')} title={`Perakende satış (${kisayolMetni(KISAYOL.perakendeSatis)})`} aria-keyshortcuts={kisayolMetni(KISAYOL.perakendeSatis)}>
              <span className="hidden sm:inline">Perakende satış</span>
              <span className="sm:hidden">Perakende</span>
            </Button>
            <Button onClick={() => setYeni(tur ?? 'satis-faturasi')} title={`Yeni fatura (${kisayolMetni(KISAYOL.yeni)})`} aria-keyshortcuts={kisayolMetni(KISAYOL.yeni)}>
              <PlusIcon className="size-4" />
              Yeni fatura
              <Kbd kisayol={KISAYOL.yeni} className="hidden pointer-fine:inline-flex" />
            </Button>
          </>
        }
      />

      <section aria-label="Fatura özeti" className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <OzetKutu icon={<InvoiceIcon className="size-4.5" />} tone="bg-brand-50 text-brand-600" label={filtreVar ? 'Listelenen fatura' : 'Fatura'} value={liste.length} hint={`Toplam ${store.faturalar.length} belge`} />
        <OzetKutu icon={<ArrowUpRightIcon className="size-4.5" />} tone="bg-emerald-50 text-emerald-600" label="Net satış (KDV dahil)" value={formatMoney(ozet.satis)} hint="Satış + perakende − iadeler" />
        <OzetKutu icon={<ArrowDownLeftIcon className="size-4.5" />} tone="bg-violet-50 text-violet-600" label="Net alış (KDV dahil)" value={formatMoney(ozet.alis)} hint="Alış + müstahsil − iadeler" />
        <OzetKutu
          icon={<PercentIcon className="size-4.5" />}
          tone="bg-amber-50 text-amber-600"
          label={ozet.kdv >= 0 ? 'KDV farkı (ödenecek)' : 'KDV farkı (devreden)'}
          value={formatMoney(Math.abs(ozet.kdv))}
          hint="Hesaplanan − indirilecek"
        />
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <div className="space-y-3 border-b border-slate-100 p-4">
          <div className="flex flex-col gap-2 md:flex-row">
            <label className="relative block min-w-0 flex-1">
              <span className="sr-only">Fatura ara</span>
              <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
              <input ref={araRef} aria-keyshortcuts="/" type="search" value={q} onChange={(e) => setParam({ q: e.target.value || null })} placeholder="Fatura no, cari, ürün veya açıklama ile ara…" className={`${inputClass} pl-9`} />
            </label>
            <select aria-label="Cariye göre filtrele" className={`${inputClass} md:w-64`} value={cariFiltre} onChange={(e) => setParam({ cari: e.target.value || null })}>
              <option value="">Tüm cariler</option>
              {carisizVar && <option value={PERAKENDE}>Perakende müşteri (cari kartsız)</option>}
              {filtreCarileri.map((c) => (
                <option key={c.id} value={c.id}>
                  {cariAdi(c)} · {c.kod}
                </option>
              ))}
            </select>
            <select
              aria-label="Sırala"
              className={`${inputClass} md:w-52`}
              value={`${alan}-${yon}`}
              onChange={(e) => {
                const [a, y] = e.target.value.split('-');
                setParam({ sirala: a ?? null, yon: y ?? null });
              }}
            >
              {SIRA_SECENEKLERI.map((o) => (
                <option key={o.v} value={o.v}>
                  {o.l}
                </option>
              ))}
            </select>
          </div>
          <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-0.5 kaydir-ipucu" role="tablist" aria-label="Fatura türü">
            <Chip aktif={!tur} onClick={() => setParam({ tur: null })} label="Tümü" sayi={turHaric.length} />
            {FATURA_TURLERI.map((t) => (
              <Chip key={t} aktif={tur === t} onClick={() => setParam({ tur: t })} label={FATURA_STIL[t].kisa} sayi={turHaric.filter((f) => f.tur === t).length} dot={FATURA_STIL[t].dot} />
            ))}
          </div>
          {(seciliCari || cariFiltre === PERAKENDE) && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 py-1 pr-1 pl-2.5 font-medium text-brand-700">
                {seciliCari ? cariAdi(seciliCari) : 'Perakende müşteri'}
                <button type="button" aria-label="Cari filtresini kaldır" onClick={() => setParam({ cari: null })} className="dokunma-serbest dokunma-genis grid size-5 place-items-center rounded-full hover:bg-brand-100">
                  <CloseIcon className="size-3" />
                </button>
              </span>
              {seciliCari && (
                <Link to={`/cari/${seciliCari.id}`} className="font-medium text-slate-500 hover:text-brand-700">
                  Cari kartına git →
                </Link>
              )}
            </div>
          )}
        </div>

        {liste.length === 0 ? (
          <BosDurum
            baslik={filtreVar ? 'Filtrelere uygun fatura bulunamadı' : 'Henüz fatura yok'}
            eylem={
              filtreVar && (
                <button type="button" onClick={() => setParams({}, { replace: true })} className="text-sm font-medium text-brand-600 hover:underline">
                  Filtreleri temizle
                </button>
              )
            }
          />
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-sm">
                <thead className="bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                  <tr>
                    <SiraBaslik alan="no" aktif={alan} yon={yon} onClick={siralaTikla} className="py-2.5 pl-4">
                      Fatura no
                    </SiraBaslik>
                    <th className="px-3 py-2.5 font-medium">Tür</th>
                    <SiraBaslik alan="tarih" aktif={alan} yon={yon} onClick={siralaTikla} className="px-3 py-2.5">
                      Tarih
                    </SiraBaslik>
                    <th className="px-3 py-2.5 font-medium">Cari / müşteri</th>
                    <th className="hidden px-3 py-2.5 font-medium lg:table-cell">Ödeme / vade</th>
                    <th className="hidden px-3 py-2.5 text-right font-medium lg:table-cell">KDV</th>
                    <SiraBaslik alan="tutar" aktif={alan} yon={yon} onClick={siralaTikla} className="py-2.5 pr-4" sag>
                      Tutar
                    </SiraBaslik>
                    <th className="w-12" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {kademeli.parca.map((f) => (
                    <FaturaSatiri key={f.id} f={f} onClick={() => navigate(`/faturalar/${f.id}`)} />
                  ))}
                </tbody>
              </table>
            </div>

            <ul className="divide-y divide-slate-100 md:hidden">
              {kademeli.parca.map((f) => {
                const t = faturaTaraf(f, store.cariById);
                return (
                  <li key={f.id} {...silme.hedef({ tur: 'islem', islemId: f.islemId })} className="flex items-center gap-1 pr-2">
                    <Link to={`/faturalar/${f.id}`} className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-4 active:bg-slate-50">
                      <IslemSimge tur={f.tur} className="size-10" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-slate-900">{t.ad}</p>
                        <p className="mt-0.5 truncate text-xs text-slate-500">
                          <span className="font-mono">{f.belgeNo}</span>
                          <BelgeIsareti islemId={f.islemId} className="ml-1" /> · {formatTarih(f.tarih)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-semibold text-slate-900 tabular-nums">{formatMoney(f.toplam.genelToplam)}</p>
                        <p className="mt-0.5 text-xs text-slate-500">{FATURA_STIL[f.tur].kisa}</p>
                      </div>
                    </Link>
                    <SatirMenusu hedef={{ tur: 'islem', islemId: f.islemId }} />
                  </li>
                );
              })}
            </ul>
            <DahaFazlaGoster kalan={kademeli.kalan} onClick={kademeli.dahaFazla} />
            <p className="border-t border-slate-100 bg-slate-50/70 px-4 py-2.5 text-right text-xs text-slate-500">
              {liste.length} fatura · {SIRA_SECENEKLERI.find((o) => o.v === `${alan}-${yon}`)?.l} sıralı
            </p>
          </>
        )}
      </section>

      {yeni && (
        <FaturaModal
          tur={yeni}
          cari={seciliCari}
          onClose={() => setYeni(null)}
          onSaved={(_m, f) => {
            setYeni(null);
            navigate(`/faturalar/${f.id}`, { state: { bildirim: `${CARI_ISLEM_ETIKET[f.tur]} kaydedildi` } });
          }}
        />
      )}
    </div>
  );
}

function FaturaSatiri({ f, onClick }: { f: Fatura; onClick: () => void }) {
  const store = useCariStore();
  const t = faturaTaraf(f, store.cariById);
  const silme = useSilme();
  const mustahsil = f.tur === 'mustahsil-makbuzu';
  return (
    <tr {...tiklanabilirSatir(onClick, silme.hedef({ tur: 'islem', islemId: f.islemId }))} className="group cursor-pointer hover:bg-brand-50/40">
      <td className="py-2.5 pl-4">
        <Link to={`/faturalar/${f.id}`} onClick={(e) => e.stopPropagation()} className="font-mono text-sm font-medium text-slate-900 group-hover:text-brand-700">
          {f.belgeNo}
        </Link>
        <BelgeIsareti islemId={f.islemId} className="ml-1" />
        {f.iadeFaturaNo && <p className="font-mono text-xs text-slate-400">↳ {f.iadeFaturaNo}</p>}
      </td>
      <td className="px-3 py-2.5">
        <FaturaTurBadge tur={f.tur} />
      </td>
      <td className="px-3 py-2.5 whitespace-nowrap text-slate-600 tabular-nums">{formatTarih(f.tarih)}</td>
      <td className="max-w-64 px-3 py-2.5">
        {t.cari ? (
          <Link to={`/cari/${t.cari.id}`} onClick={(e) => e.stopPropagation()} className="block truncate font-medium text-slate-900 hover:text-brand-700 hover:underline">
            {t.ad}
          </Link>
        ) : (
          <p className="truncate font-medium text-slate-600">{t.ad}</p>
        )}
        <p className="truncate text-xs text-slate-400">{t.alt}</p>
      </td>
      <td className="hidden px-3 py-2.5 whitespace-nowrap text-slate-600 lg:table-cell">
        {faturaOdemeTipi(f) === 'vadeli' ? <span className="tabular-nums">{formatTarih(f.vadeTarihi)}</span> : faturaOdemeEtiketi(f)}
      </td>
      <td className="hidden px-3 py-2.5 text-right whitespace-nowrap text-slate-500 tabular-nums lg:table-cell">{mustahsil ? '—' : formatMoney(f.toplam.kdvToplam)}</td>
      <td className="py-2.5 pr-4 text-right whitespace-nowrap">
        <p className="font-semibold text-slate-900 tabular-nums">{formatMoney(f.toplam.genelToplam)}</p>
        {mustahsil && <p className="text-xs text-slate-400 tabular-nums">Net {formatMoney(f.toplam.cariTutar)}</p>}
      </td>
      <td className="py-2.5 pr-2 text-right">
        <SatirMenusu hedef={{ tur: 'islem', islemId: f.islemId }} />
      </td>
    </tr>
  );
}

function SiraBaslik({
  alan,
  aktif,
  yon,
  onClick,
  className,
  sag,
  children,
}: {
  alan: SiraAlan;
  aktif: SiraAlan;
  yon: SiraYon;
  onClick: (a: SiraAlan) => void;
  className: string;
  sag?: boolean;
  children: string;
}) {
  const secili = alan === aktif;
  return (
    <th className={`font-medium ${sag ? 'text-right' : ''} ${className}`} aria-sort={secili ? (yon === 'artan' ? 'ascending' : 'descending') : 'none'}>
      <button type="button" onClick={() => onClick(alan)} className={`inline-flex items-center gap-1 rounded-md hover:text-slate-900 ${secili ? 'text-slate-900' : ''}`}>
        {children}
        {secili ? <span aria-hidden>{yon === 'artan' ? '↑' : '↓'}</span> : <SortIcon className="size-3.5 opacity-50" />}
      </button>
    </th>
  );
}
