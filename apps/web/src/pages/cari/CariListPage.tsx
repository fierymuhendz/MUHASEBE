import { useMemo, useRef, useState, type ReactNode, type Ref } from 'react';
import { tiklanabilirSatir } from '@/components/tiklanabilirSatir';
import { Link, useNavigate } from 'react-router-dom';
import { formatMoney, type CariKart, type CariTur } from '@muhasebe/shared';
import { PageHeader } from '@/components/PageHeader';
import { Button, inputClass } from '@/components/form';
import { DahaFazlaGoster, useKademeli } from '@/components/islem/KademeliListe';
import { useIslemKisayollari } from '@/components/islem/useIslemKisayollari';
import { Kbd } from '@/components/Kbd';
import { kisayolMetni } from '@/lib/kisayol';
import { KISAYOL } from '@/lib/kisayolHaritasi';
import { ArrowDownLeftIcon, ArrowUpRightIcon, CheckIcon, ChevronDownIcon, CloseIcon, PlusIcon, SearchIcon, SortIcon, UsersIcon } from '@/components/icons';
import { SatirMenusu, useSilme } from '@/components/silme/SilmeProvider';
import { useYeniParam } from '@/lib/yeniParam';
import { useCariStore } from '@/data/cariStore';
import { gorunenTurler, useCariTurleri } from '@/data/cariTurleri';
import { Bakiye, CariAvatar, TurBadge, turStili, trCompare, trLower } from './cariUi';
import { CariFormModal } from './forms/CariFormModal';
import { TopluTurModal } from './forms/TopluTurModal';
import { CariSekmeleri } from './CariSekmeleri';

type SortKey = 'ad' | 'soyad' | 'kod' | 'bakiye';
type Sort = { key: SortKey; dir: 'asc' | 'desc' };

const SIRALAMA_SECENEKLERI: { value: string; label: string; sort: Sort }[] = [
  { value: 'ad-asc', label: 'Ada göre (A → Z)', sort: { key: 'ad', dir: 'asc' } },
  { value: 'ad-desc', label: 'Ada göre (Z → A)', sort: { key: 'ad', dir: 'desc' } },
  { value: 'soyad-asc', label: 'Soyada göre (A → Z)', sort: { key: 'soyad', dir: 'asc' } },
  { value: 'soyad-desc', label: 'Soyada göre (Z → A)', sort: { key: 'soyad', dir: 'desc' } },
  { value: 'kod-asc', label: 'Koda göre (artan)', sort: { key: 'kod', dir: 'asc' } },
  { value: 'kod-desc', label: 'Koda göre (azalan)', sort: { key: 'kod', dir: 'desc' } },
  { value: 'bakiye-desc', label: 'Bakiyeye göre (yüksek → düşük)', sort: { key: 'bakiye', dir: 'desc' } },
];

/** Aranan metni vurgular. */
function Vurgu({ text, q }: { text: string; q: string }) {
  if (!q) return <>{text}</>;
  const i = trLower(text).indexOf(trLower(q));
  if (i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <mark className="rounded bg-amber-100 px-0.5 text-inherit">{text.slice(i, i + q.length)}</mark>
      {text.slice(i + q.length)}
    </>
  );
}

function SearchBox({ label, value, onChange, placeholder, inputRef }: { label: string; value: string; onChange: (v: string) => void; placeholder: string; inputRef?: Ref<HTMLInputElement> }) {
  return (
    <label className="relative block min-w-0 flex-1">
      <span className="sr-only">{label}</span>
      <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
      <input
        ref={inputRef}
        aria-keyshortcuts={inputRef ? '/' : undefined}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`${inputClass} pl-9`}
      />
    </label>
  );
}

export function CariListPage() {
  const store = useCariStore();
  const cariTurleri = useCariTurleri();
  const silme = useSilme();
  const navigate = useNavigate();
  const [adQ, setAdQ] = useState('');
  const [soyadQ, setSoyadQ] = useState('');
  const [tur, setTur] = useState<CariTur | 'hepsi'>('hepsi');
  const [sort, setSort] = useState<Sort>({ key: 'ad', dir: 'asc' });
  const [yeniAcik, setYeniAcik] = useState(false);
  useYeniParam(() => setYeniAcik(true));
  // Toplu işlem seçimi (kimlikler). Yalnızca listede görünen seçili kartlar işleme girer.
  const [secim, setSecim] = useState<Set<string>>(() => new Set());
  // Mobilde satıra dokunmak kartı açar; "Seç" ile seçim kipine geçilir.
  const [secimModu, setSecimModu] = useState(false);
  const [topluTurAcik, setTopluTurAcik] = useState(false);
  const [bilgi, setBilgi] = useState<string | null>(null);
  const araRef = useRef<HTMLInputElement>(null);

  const bakiyeler = useMemo(() => {
    const m = new Map<string, number>();
    for (const h of store.hareketler) m.set(h.cariId, (m.get(h.cariId) ?? 0) + h.borc - h.alacak);
    return m;
  }, [store.hareketler]);

  const turSayilari = useMemo(() => {
    const m = new Map<CariTur, number>();
    for (const c of store.cariler) m.set(c.tur, (m.get(c.tur) ?? 0) + 1);
    return m;
  }, [store.cariler]);

  const liste = useMemo(() => {
    const a = trLower(adQ.trim());
    // Tek arama kutusu: ad, soyad, ünvan ve kod birlikte aranır.
    const filtreli = store.cariler.filter(
      (c) => (tur === 'hepsi' || c.tur === tur) && (!a || trLower(`${c.ad} ${c.soyad ?? ''} ${c.kod}`).includes(a) || trLower(`${c.soyad ?? ''} ${c.ad}`).includes(a)),
    );
    const yon = sort.dir === 'asc' ? 1 : -1;
    return filtreli.sort((x, y) => {
      let r = 0;
      if (sort.key === 'ad') r = trCompare(x.ad, y.ad) || trCompare(x.soyad ?? '', y.soyad ?? '');
      else if (sort.key === 'soyad') {
        // Soyadı olmayan kartlar (firmalar) her zaman sona.
        if (!x.soyad !== !y.soyad) return x.soyad ? -1 : 1;
        r = trCompare(x.soyad ?? '', y.soyad ?? '') || trCompare(x.ad, y.ad);
      } else if (sort.key === 'kod') r = x.kod.localeCompare(y.kod, 'tr-TR', { numeric: true });
      else r = (bakiyeler.get(x.id) ?? 0) - (bakiyeler.get(y.id) ?? 0);
      return r * yon;
    });
  }, [store.cariler, adQ, soyadQ, tur, sort, bakiyeler]);

  const ozet = useMemo(() => {
    let borclu = 0;
    let alacakli = 0;
    for (const c of liste) {
      const b = bakiyeler.get(c.id) ?? 0;
      if (b > 0) borclu += b;
      else alacakli -= b;
    }
    return { borclu, alacakli, net: borclu - alacakli };
  }, [liste, bakiyeler]);

  const seciliListe = useMemo(() => liste.filter((c) => secim.has(c.id)), [liste, secim]);
  const tumuSecili = liste.length > 0 && seciliListe.length === liste.length;

  const secDegistir = (id: string) =>
    setSecim((s) => {
      const y = new Set(s);
      if (y.has(id)) y.delete(id);
      else y.add(id);
      return y;
    });
  const tumunuSec = () => setSecim(tumuSecili ? new Set() : new Set(liste.map((c) => c.id)));
  const secimiBitir = () => {
    setSecim(new Set());
    setSecimModu(false);
  };

  const basliktanSirala = (key: SortKey) =>
    setSort((s) => ({ key, dir: s.key === key && s.dir === 'asc' ? 'desc' : 'asc' }));

  const filtreVar = adQ || soyadQ || tur !== 'hepsi';
  const kademeli = useKademeli(liste, `${adQ}|${soyadQ}|${tur}|${sort.key}${sort.dir}`);

  useIslemKisayollari({
    etkin: !yeniAcik && !topluTurAcik,
    yeni: () => setYeniAcik(true),
    ara: () => araRef.current?.focus(),
  });

  return (
    <div className="mx-auto max-w-7xl">
      <CariSekmeleri />
      <PageHeader
        title="Cari Hesaplar"
        description="Müşteri, tedarikçi, personel ve diğer cari kartlarınız"
        actions={
          <Button onClick={() => setYeniAcik(true)} title={`Yeni cari (${kisayolMetni(KISAYOL.yeni)})`} aria-keyshortcuts={kisayolMetni(KISAYOL.yeni)}>
            <PlusIcon className="size-4" />
            Yeni cari
            <Kbd kisayol={KISAYOL.yeni} className="hidden pointer-fine:inline-flex" />
          </Button>
        }
      />

      {/* Özet */}
      <section aria-label="Cari özet" className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <OzetKutu icon={<UsersIcon className="size-[18px]" />} tone="bg-brand-50 text-brand-600" label="Listelenen kart" value={`${liste.length} / ${store.cariler.length}`} />
        <OzetKutu icon={<ArrowDownLeftIcon className="size-[18px]" />} tone="bg-emerald-50 text-emerald-600" label="Borçlu cariler (alacağımız)" value={formatMoney(ozet.borclu)} />
        <OzetKutu icon={<ArrowUpRightIcon className="size-[18px]" />} tone="bg-rose-50 text-rose-600" label="Alacaklı cariler (borcumuz)" value={formatMoney(ozet.alacakli)} />
        <OzetKutu icon={<SortIcon className="size-[18px]" />} tone="bg-slate-100 text-slate-600" label="Net bakiye" value={<Bakiye kurus={ozet.net} />} />
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        {/* Araç çubuğu */}
        <div className="space-y-3 border-b border-slate-100 p-4">
          <div className="flex flex-col gap-2 md:flex-row">
            <SearchBox label="Cari ara" value={adQ} onChange={setAdQ} placeholder="Ad, soyad, ünvan ya da kod ile ara…" inputRef={araRef} />
            <label className="relative md:w-64">
              <span className="sr-only">Sıralama</span>
              <SortIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
              <select
                className={`${inputClass} appearance-none pr-9 pl-9`}
                value={`${sort.key}-${sort.dir}`}
                onChange={(e) => {
                  const o = SIRALAMA_SECENEKLERI.find((x) => x.value === e.target.value);
                  if (o) setSort(o.sort);
                }}
              >
                {SIRALAMA_SECENEKLERI.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
                {!SIRALAMA_SECENEKLERI.some((o) => o.value === `${sort.key}-${sort.dir}`) && (
                  <option value={`${sort.key}-${sort.dir}`}>Özel sıralama</option>
                )}
              </select>
            </label>
          </div>
          {bilgi && (
            <div role="status" className="flex items-start gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
              <CheckIcon className="mt-0.5 size-4 shrink-0" />
              <span className="flex-1">{bilgi}</span>
              <button type="button" aria-label="Kapat" className="text-emerald-700/70 hover:text-emerald-900" onClick={() => setBilgi(null)}>
                <CloseIcon className="size-4" />
              </button>
            </div>
          )}
          {/* Mobilde seçim kipi */}
          <div className="flex items-center gap-2 md:hidden">
            {secimModu ? (
              <>
                <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700">
                  <SecimKutusu checked={tumuSecili} indeterminate={!tumuSecili && seciliListe.length > 0} onChange={tumunuSec} label="Tümünü seç" />
                  Tümünü seç
                </label>
                <span className="text-xs text-slate-500 tabular-nums">{seciliListe.length} seçili</span>
                <button type="button" className="ml-auto text-sm font-medium text-brand-600" onClick={secimiBitir}>
                  Bitti
                </button>
              </>
            ) : (
              <button
                type="button"
                className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-medium text-brand-600 hover:bg-brand-50"
                onClick={() => {
                  setSecimModu(true);
                  setBilgi(null);
                }}
              >
                <CheckIcon className="size-4" />
                Seç
              </button>
            )}
          </div>
          <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-0.5" role="tablist" aria-label="Kod türü">
            <TurChip aktif={tur === 'hepsi'} onClick={() => setTur('hepsi')} label="Tümü" sayi={store.cariler.length} />
            {gorunenTurler(cariTurleri.hepsi, turSayilari.keys()).map((t) => (
              <TurChip key={t.kod} aktif={tur === t.kod} onClick={() => setTur(t.kod)} label={t.ad} sayi={turSayilari.get(t.kod) ?? 0} dot={turStili(t.kod).dot} />
            ))}
          </div>
        </div>

        {liste.length === 0 ? (
          <div className="grid place-items-center gap-2 px-6 py-16 text-center">
            <span className="grid size-12 place-items-center rounded-2xl bg-slate-100 text-slate-400">
              <SearchIcon className="size-6" />
            </span>
            <p className="font-medium text-slate-700">Aramanıza uygun cari bulunamadı</p>
            {filtreVar && (
              <button
                type="button"
                className="text-sm font-medium text-brand-600 hover:underline"
                onClick={() => {
                  setAdQ('');
                  setSoyadQ('');
                  setTur('hepsi');
                }}
              >
                Filtreleri temizle
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Masaüstü tablo */}
            <table className="hidden w-full text-sm md:table">
              <thead className="bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                <tr>
                  <th className="w-10 py-2.5 pl-4">
                    <SecimKutusu checked={tumuSecili} indeterminate={!tumuSecili && seciliListe.length > 0} onChange={tumunuSec} label="Listedeki tüm carileri seç" />
                  </th>
                  <Th onClick={() => basliktanSirala('kod')} aktif={sort.key === 'kod'} dir={sort.dir} className="w-32 pl-1">
                    Kod
                  </Th>
                  <Th onClick={() => basliktanSirala('ad')} aktif={sort.key === 'ad'} dir={sort.dir}>
                    Ad / Ünvan
                  </Th>
                  <Th onClick={() => basliktanSirala('soyad')} aktif={sort.key === 'soyad'} dir={sort.dir}>
                    Soyad
                  </Th>
                  <th className="px-3 py-2.5 font-medium">Tür</th>
                  <th className="hidden px-3 py-2.5 font-medium lg:table-cell">İl</th>
                  <Th onClick={() => basliktanSirala('bakiye')} aktif={sort.key === 'bakiye'} dir={sort.dir} className="pr-1 text-right" alignRight>
                    Bakiye
                  </Th>
                  <th className="w-12" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {kademeli.parca.map((c) => (
                  <tr
                    key={c.id}
                    {...tiklanabilirSatir(() => navigate(`/cari/${c.id}`), silme.hedef({ tur: 'cari', id: c.id }))}
                    className={`group cursor-pointer transition ${secim.has(c.id) ? 'bg-brand-50/70' : 'hover:bg-brand-50/40'}`}
                  >
                    <td className="py-2.5 pl-4" onClick={(e) => e.stopPropagation()}>
                      <SecimKutusu checked={secim.has(c.id)} onChange={() => secDegistir(c.id)} label={`${c.ad} seç`} />
                    </td>
                    <td className="py-2.5 pl-1 font-mono text-xs text-slate-500">
                      {c.kod}
                    </td>
                    <td className="px-3 py-2.5">
                      <Link to={`/cari/${c.id}`} className="flex items-center gap-3 font-medium text-slate-900 outline-none group-hover:text-brand-700 focus-visible:underline" onClick={(e) => e.stopPropagation()}>
                        <CariAvatar cari={c} />
                        <span className="truncate">
                          <Vurgu text={c.ad} q={adQ.trim()} />
                        </span>
                      </Link>
                    </td>
                    <td className="px-3 py-2.5 text-slate-700">{c.soyad ? <Vurgu text={c.soyad} q={adQ.trim()} /> : <span className="text-slate-300">—</span>}</td>
                    <td className="px-3 py-2.5">
                      <TurBadge tur={c.tur} />
                    </td>
                    <td className="hidden px-3 py-2.5 text-slate-500 lg:table-cell">{c.il ?? '—'}</td>
                    <td className="py-2.5 pr-1 text-right font-medium">
                      <Bakiye kurus={bakiyeler.get(c.id) ?? 0} />
                    </td>
                    <td className="py-2.5 pr-2 text-right" onClick={(e) => e.stopPropagation()}>
                      <SatirMenusu hedef={{ tur: 'cari', id: c.id }} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Mobil kart listesi */}
            <ul className="divide-y divide-slate-100 md:hidden">
              {kademeli.parca.map((c) => (
                <li key={c.id} {...silme.hedef({ tur: 'cari', id: c.id })} className="flex items-center pr-2">
                  <CariSatirMobil
                    cari={c}
                    bakiye={bakiyeler.get(c.id) ?? 0}
                    adQ={adQ.trim()}
                    soyadQ={adQ.trim()}
                    secim={secimModu ? { secili: secim.has(c.id), degistir: () => secDegistir(c.id) } : undefined}
                  />
                  {!secimModu && <SatirMenusu hedef={{ tur: 'cari', id: c.id }} />}
                </li>
              ))}
            </ul>
            <DahaFazlaGoster kalan={kademeli.kalan} onClick={kademeli.dahaFazla} />
          </>
        )}
      </section>

      {/* Toplu işlem çubuğu */}
      {seciliListe.length > 0 && (
        <>
          <div className="h-20" aria-hidden />
          <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center p-3 sm:bottom-4">
            <div
              role="toolbar"
              aria-label="Toplu işlemler"
              className="pointer-events-auto flex w-full max-w-xl items-center gap-2 rounded-2xl bg-slate-900 py-2 pr-2 pl-4 text-white shadow-xl shadow-slate-900/20"
            >
              <span className="text-sm font-medium tabular-nums">{seciliListe.length} cari seçildi</span>
              <button type="button" className="hidden text-xs text-white/60 hover:text-white sm:inline" onClick={() => setSecim(new Set())}>
                Seçimi temizle
              </button>
              <span className="flex-1" />
              <button
                type="button"
                className="inline-flex items-center gap-1.5 rounded-xl bg-brand-500 px-3 py-2 text-sm font-medium text-white hover:bg-brand-600"
                onClick={() => setTopluTurAcik(true)}
              >
                <UsersIcon className="size-4" />
                Cari türünü değiştir
              </button>
              <button type="button" aria-label="Seçimi kapat" className="grid size-9 place-items-center rounded-xl text-white/70 hover:text-white" onClick={secimiBitir}>
                <CloseIcon className="size-4" />
              </button>
            </div>
          </div>
        </>
      )}

      <TopluTurModal
        open={topluTurAcik}
        onClose={() => setTopluTurAcik(false)}
        cariler={seciliListe}
        onSaved={(n, t) => {
          secimiBitir();
          setBilgi(n ? `${n} carinin türü "${cariTurleri.etiket(t)}" olarak değiştirildi.` : null);
        }}
      />

      <CariFormModal open={yeniAcik} onClose={() => setYeniAcik(false)} onSaved={(c) => navigate(`/cari/${c.id}`)} />
    </div>
  );
}

function CariSatirMobil({
  cari,
  bakiye,
  adQ,
  soyadQ,
  secim,
}: {
  cari: CariKart;
  bakiye: number;
  adQ: string;
  soyadQ: string;
  /** Seçim kipinde satıra dokunmak kartı açmaz, seçer. */
  secim?: { secili: boolean; degistir: () => void };
}) {
  const { etiket } = useCariTurleri();
  const icerik = (
    <>
      <CariAvatar cari={cari} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-slate-900">
          <Vurgu text={cari.ad} q={adQ} />
          {cari.soyad && (
            <>
              {' '}
              <Vurgu text={cari.soyad} q={soyadQ} />
            </>
          )}
        </p>
        <p className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
          <span className="font-mono">{cari.kod}</span>
          <span className={`size-1 rounded-full ${turStili(cari.tur).dot}`} />
          {etiket(cari.tur)}
        </p>
      </div>
      <Bakiye kurus={bakiye} className="text-sm font-medium" />
    </>
  );
  if (secim) {
    return (
      <label className={`flex min-w-0 flex-1 cursor-pointer items-center gap-3 px-4 py-3 ${secim.secili ? 'bg-brand-50/70' : 'active:bg-slate-50'}`}>
        <SecimKutusu checked={secim.secili} onChange={secim.degistir} label={`${cari.ad} seç`} />
        {icerik}
      </label>
    );
  }
  return (
    <Link to={`/cari/${cari.id}`} className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-4 active:bg-slate-50">
      {icerik}
    </Link>
  );
}

/** Satır seçimi kutusu (başlıkta kısmi seçim için `indeterminate`). */
function SecimKutusu({ checked, indeterminate = false, onChange, label }: { checked: boolean; indeterminate?: boolean; onChange: () => void; label: string }) {
  return (
    <input
      type="checkbox"
      aria-label={label}
      className="size-4 cursor-pointer rounded border-slate-300 accent-brand-600"
      checked={checked}
      ref={(el) => {
        if (el) el.indeterminate = indeterminate;
      }}
      onChange={onChange}
    />
  );
}

function OzetKutu({ icon, tone, label, value }: { icon: ReactNode; tone: string; label: string; value: ReactNode }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 shadow-sm">
      <span className={`hidden size-9 shrink-0 place-items-center rounded-xl sm:grid ${tone}`}>{icon}</span>
      <div className="min-w-0">
        <p className="text-xs leading-tight font-medium text-slate-500 sm:text-xs">{label}</p>
        <p className="truncate text-[15px] font-semibold text-slate-900 tabular-nums sm:text-base">{value}</p>
      </div>
    </div>
  );
}

function TurChip({ aktif, onClick, label, sayi, dot }: { aktif: boolean; onClick: () => void; label: string; sayi: number; dot?: string }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={aktif}
      onClick={onClick}
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition ${
        aktif ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
      }`}
    >
      {dot && <span className={`size-1.5 rounded-full ${dot}`} />}
      {label}
      <span className={`tabular-nums ${aktif ? 'text-white/60' : 'text-slate-400'}`}>{sayi}</span>
    </button>
  );
}

function Th({
  children,
  onClick,
  aktif,
  dir,
  className = '',
  alignRight,
}: {
  children: ReactNode;
  onClick: () => void;
  aktif: boolean;
  dir: 'asc' | 'desc';
  className?: string;
  alignRight?: boolean;
}) {
  return (
    <th className={`px-3 py-2.5 font-medium ${className}`} aria-sort={aktif ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button
        type="button"
        onClick={onClick}
        className={`inline-flex items-center gap-1 hover:text-slate-900 ${aktif ? 'text-slate-900' : ''} ${alignRight ? 'flex-row-reverse' : ''}`}
      >
        {children}
        <span className={`text-xs ${aktif ? 'opacity-100' : 'opacity-30'}`}>{aktif && dir === 'desc' ? '▼' : '▲'}</span>
      </button>
    </th>
  );
}
