import { TarihInput } from '@/components/TarihInput';
import { useCallback, useMemo, useRef, useState, type ComponentType } from 'react';
import { Link } from 'react-router-dom';
import { KASA_ISLEM_ETIKET, KASA_ISLEM_YON, formatMoney, kasaYuruyenBakiye, type KasaHareket, type KasaIslemTuru } from '@muhasebe/shared';
import { PageHeader } from '@/components/PageHeader';
import { Button, bugunISO, formatTarih, inputClass } from '@/components/form';
import { AcilisFisiModal } from '@/components/AcilisFisiModal';
import { YonIsareti } from '@/components/IslemMenusu';
import { Bildirim } from '@/components/islem/Bildirim';
import { useYeniParam } from '@/lib/yeniParam';
import { KisayolYardimi } from '@/components/islem/KisayolYardimi';
import { DahaFazlaGoster, useKademeli } from '@/components/islem/KademeliListe';
import { FiltreCipleri, hareketFiltreUygun } from '@/components/islem/hareketFiltre';
import { YeniIslemPaneli, type IslemGrubu as PanelGrubu } from '@/components/islem/YeniIslemPaneli';
import { useIslemKisayollari } from '@/components/islem/useIslemKisayollari';
import { Kbd } from '@/components/Kbd';
import { kisayolMetni, type Kisayol } from '@/lib/kisayol';
import { KISAYOL } from '@/lib/kisayolHaritasi';
import { BankIcon, CashIcon, ChequeIcon, FileIcon, PlusIcon, SearchIcon, UsersIcon } from '@/components/icons';
import { BelgeIsareti, SatirMenusu, useSilme } from '@/components/silme/SilmeProvider';
import { useCariStore } from '@/data/cariStore';
import { cariAdi, trLower } from '../cari/cariUi';
import { KasaFormModal } from './forms/KasaFormModal';
import { KasaIslemModal, type KasaIslem } from './forms/KasaIslemModal';
import { KasaIslemSimge, KasaTutar } from './kasaUi';

/** Kasa sayfasındaki işlem düğmeleri: kasa işlem formları + yalnızca bu kasayı etkileyen açılış fişi. */
type Islem = KasaIslem | 'acilis-fisi';
const islemYonu = (t: Islem) => (t === 'acilis-fisi' ? 'giris' : KASA_ISLEM_YON[t]);

interface IslemGrubu {
  baslik: string;
  aciklama: string;
  icon: ComponentType<{ className?: string }>;
  tone: string;
  islemler: [Islem, string][];
}

const ISLEM_GRUPLARI: IslemGrubu[] = [
  {
    baslik: 'Cari',
    aciklama: 'Cari ekstresine de yansır',
    icon: UsersIcon,
    tone: 'from-emerald-400 to-teal-500',
    islemler: [
      ['cari-tahsilat', 'Tahsilat'],
      ['cari-odeme', 'Ödeme'],
    ],
  },
  {
    baslik: 'Banka',
    aciklama: 'Kasa ↔ banka hesabı',
    icon: BankIcon,
    tone: 'from-sky-400 to-cyan-500',
    islemler: [
      ['bankadan-cekilen', 'Bankadan çekilen'],
      ['bankaya-yatirilan', 'Bankaya yatırılan'],
    ],
  },
  {
    baslik: 'Çek',
    aciklama: 'Portföydeki çeklerle',
    icon: ChequeIcon,
    tone: 'from-fuchsia-500 to-pink-500',
    islemler: [
      ['cek-tahsilat', 'Çek tahsilatı'],
      ['cek-odeme', 'Çek ödemesi'],
    ],
  },
  {
    baslik: 'Kasa',
    aciklama: 'Yalnızca bu kasaya yazılır',
    icon: FileIcon,
    tone: 'from-amber-400 to-orange-500',
    islemler: [['acilis-fisi', 'Açılış fişi']],
  },
];

/** Kısayollar ortak haritadan gelir (`lib/kisayolHaritasi.ts`): aynı tuş Banka ve Cari kartında da aynı işlemi açar. */
const ISLEM_KISAYOL: Record<Islem, Kisayol> = {
  'cari-tahsilat': KISAYOL.tahsilat,
  'cari-odeme': KISAYOL.odeme,
  'bankadan-cekilen': KISAYOL.paraCekme,
  'bankaya-yatirilan': KISAYOL.paraYatirma,
  'cek-tahsilat': KISAYOL.cekGiris,
  'cek-odeme': KISAYOL.cekCikis,
  'acilis-fisi': KISAYOL.acilisFisi,
};
const YENI_KASA_KISAYOL = KISAYOL.yeni;

const PANEL_GRUPLARI: PanelGrubu<Islem>[] = ISLEM_GRUPLARI.map((g) => ({
  baslik: g.baslik,
  aciklama: g.aciklama,
  icon: g.icon,
  tone: g.tone,
  ogeler: g.islemler.map(([t, etiket]) => {
    const giris = islemYonu(t) === 'giris';
    return {
      id: t,
      etiket,
      kisayol: ISLEM_KISAYOL[t],
      ipucu: t === 'acilis-fisi' ? 'Açılış bakiyesi, karşı hesap yok' : giris ? 'Kasaya giriş' : 'Kasadan çıkış',
      isaret: <YonIsareti yon={t === 'acilis-fisi' ? 'acilis' : giris ? 'giris' : 'cikis'} />,
    };
  }),
}));

type Filtre = 'hepsi' | 'giris' | 'cikis' | 'cari' | 'banka' | 'cek' | 'perakende';
const FILTRELER: [Filtre, string][] = [
  ['hepsi', 'Tümü'],
  ['giris', 'Girişler'],
  ['cikis', 'Çıkışlar'],
  ['cari', 'Cari'],
  ['banka', 'Banka'],
  ['cek', 'Çek'],
  ['perakende', 'Perakende'],
];
const FILTRE_TURLERI: Record<'cari' | 'banka' | 'cek' | 'perakende', KasaIslemTuru[]> = {
  cari: ['cari-tahsilat', 'cari-odeme'],
  banka: ['bankaya-yatirilan', 'bankadan-cekilen'],
  cek: ['cek-tahsilat', 'cek-odeme'],
  perakende: ['perakende-satis', 'perakende-iade'],
};

const filtreUygun = (h: KasaHareket, f: Filtre) => hareketFiltreUygun(h.islemTuru, KASA_ISLEM_YON[h.islemTuru], f, FILTRE_TURLERI);

export function KasaPage() {
  const store = useCariStore();
  const silme = useSilme();
  const [kasaId, setKasaId] = useState(() => store.varsayilanKasa?.id ?? '');
  const [aktif, setAktif] = useState<Islem | null>(null);
  const [yeniKasa, setYeniKasa] = useState(false);
  const [filtre, setFiltre] = useState<Filtre>('hepsi');
  const [baslangic, setBaslangic] = useState('');
  const [bitis, setBitis] = useState('');
  const [q, setQ] = useState('');
  const [bildirim, setBildirim] = useState<string | null>(null);
  const [yardim, setYardim] = useState(false);
  const araRef = useRef<HTMLInputElement>(null);
  const bildirimiKapat = useCallback(() => setBildirim(null), []);

  useYeniParam((d) => setAktif(d === 'odeme' ? 'cari-odeme' : 'cari-tahsilat'));

  const kasa = store.kasaById(kasaId) ?? store.varsayilanKasa;
  const kasalar = store.kasalar.filter((k) => k.aktif);

  // Yürüyen bakiye tüm hareketler üzerinden hesaplanır; filtre sadece gösterimi daraltır.
  const hareketler = useMemo(() => (kasa ? kasaYuruyenBakiye(store.kasaHareketleriOf(kasa.id)) : []), [store.kasaHareketleri, kasa]);

  const s = trLower(q.trim());
  const aralikta = hareketler.filter((h) => (!baslangic || h.tarih >= baslangic) && (!bitis || h.tarih <= bitis));
  const devreden = baslangic ? hareketler.filter((h) => h.tarih < baslangic).reduce((t, h) => t + h.giris - h.cikis, 0) : null;
  const gorunen = aralikta.filter((h) => {
    if (!filtreUygun(h, filtre)) return false;
    if (!s) return true;
    const cari = store.cariById(h.cariId);
    return trLower(`${h.belgeNo} ${h.aciklama} ${KASA_ISLEM_ETIKET[h.islemTuru]} ${cari ? cariAdi(cari) : ''}`).includes(s);
  });
  const toplamGiris = gorunen.reduce((t, h) => t + h.giris, 0);
  const toplamCikis = gorunen.reduce((t, h) => t + h.cikis, 0);

  const bakiye = hareketler[hareketler.length - 1]?.bakiye ?? 0;
  const tumGiris = hareketler.reduce((t, h) => t + h.giris, 0);
  const tumCikis = hareketler.reduce((t, h) => t + h.cikis, 0);
  const bugun = bugunISO();
  const bugunSayisi = hareketler.filter((h) => h.tarih === bugun).length;

  const kapat = useCallback(() => setAktif(null), []);
  const kaydedildi = useCallback((m: string) => {
    setAktif(null);
    setFiltre('hepsi');
    setBildirim(m);
  }, []);

  // En yeni işlem en üstte. Yürüyen bakiye eskiden yeniye hesaplandığı için her satırda doğru kalır;
  // dönem başındaki devreden bakiye satırı listenin en altında, tüm satırlar gösterilince görünür.
  const kademeli = useKademeli([...gorunen].reverse(), `${kasa?.id}|${filtre}|${baslangic}|${bitis}|${q}`);

  useIslemKisayollari<Islem>({
    etkin: !aktif && !yeniKasa && !yardim,
    islemlerAcik: !!kasa,
    islemler: ISLEM_KISAYOL,
    islemAc: setAktif,
    yeni: () => setYeniKasa(true),
    ara: () => araRef.current?.focus(),
    yardim: () => setYardim(true),
    sira: { adet: kasalar.length, sec: (i) => kasalar[i] && setKasaId(kasalar[i].id) },
  });

  if (!kasa) {
    return (
      <div className="mx-auto max-w-7xl">
        <PageHeader title="Kasa" actions={<Button onClick={() => setYeniKasa(true)}>Yeni kasa</Button>} />
        {yeniKasa && <KasaFormModal onClose={() => setYeniKasa(false)} onSaved={(k, m) => (setYeniKasa(false), setKasaId(k.id), setBildirim(m))} />}
      </div>
    );
  }

  const bankaAdi = (id?: string) => store.bankaHesaplari.find((b) => b.id === id);
  const cekBul = (id?: string) => store.cekler.find((c) => c.id === id);

  function baglanti(h: KasaHareket) {
    const cari = store.cariById(h.cariId);
    if (cari)
      return (
        <Link to={`/cari/${cari.id}`} className="text-xs font-medium text-brand-600 hover:underline">
          Cari: {cariAdi(cari)}
        </Link>
      );
    const banka = bankaAdi(h.bankaHesapId);
    if (banka) return <p className="truncate text-xs text-slate-500">Banka: {banka.ad}</p>;
    const cek = cekBul(h.cekId);
    if (cek) return <p className="truncate text-xs text-slate-500">Çek: {cek.banka} · No {cek.cekNo} · vade {formatTarih(cek.vadeTarihi)}</p>;
    return null;
  }

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="Kasa"
        actions={
          <Button variant="secondary" onClick={() => setYeniKasa(true)} title={`Yeni kasa (${kisayolMetni(YENI_KASA_KISAYOL)})`} aria-keyshortcuts={kisayolMetni(YENI_KASA_KISAYOL)}>
            <PlusIcon className="size-4" />
            Yeni kasa
            <Kbd kisayol={YENI_KASA_KISAYOL} className="hidden pointer-fine:inline-flex" />
          </Button>
        }
      />

      {/* Kasa seçimi (birden fazla kasa varsa) */}
      {kasalar.length > 1 && (
        <div role="tablist" aria-label="Kasalar" className="-mx-1 mb-4 flex gap-2 overflow-x-auto px-1 pb-1">
          {kasalar.map((k) => {
            const secili = k.id === kasa.id;
            return (
              <div
                key={k.id}
                {...silme.hedef({ tur: 'kasa', id: k.id })}
                className={`flex shrink-0 items-center rounded-2xl border pr-1 transition ${secili ? 'border-brand-500 bg-white ring-4 ring-brand-500/10' : 'border-slate-200 bg-white/60 hover:bg-white'}`}
              >
                <button type="button" role="tab" aria-selected={secili} onClick={() => setKasaId(k.id)} className="flex items-center gap-3 rounded-2xl py-2.5 pr-2 pl-4 text-left">
                  <span className={`grid size-8 place-items-center rounded-xl ${secili ? 'bg-brand-50 text-brand-700' : 'bg-slate-100 text-slate-500'}`}>
                    <CashIcon className="size-4" />
                  </span>
                  <span>
                    <span className="block text-sm font-medium text-slate-900">{k.ad}</span>
                    <span className="block text-xs text-slate-500 tabular-nums">{formatMoney(store.kasaBakiyesi(k.id))}</span>
                  </span>
                </button>
                <SatirMenusu hedef={{ tur: 'kasa', id: k.id }} />
              </div>
            );
          })}
        </div>
      )}

      {/* Kasa özeti */}
      <section className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 shadow-sm sm:flex-row sm:items-center sm:gap-6">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
            <CashIcon className="size-5" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-base font-semibold text-slate-900">{kasa.ad}</h2>
              {kasa.varsayilan && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">Varsayılan</span>}
            </div>
            <p className="font-mono text-xs text-slate-500">
              {kasa.kod} · {kasa.paraBirimi}
            </p>
          </div>
        </div>
        <dl className="flex flex-wrap items-baseline gap-x-6 gap-y-1 text-sm">
          <div className="flex items-baseline gap-1.5">
            <dt className="text-xs text-slate-500">Giriş</dt>
            <dd className="font-medium text-emerald-700 tabular-nums">{formatMoney(tumGiris)}</dd>
          </div>
          <div className="flex items-baseline gap-1.5">
            <dt className="text-xs text-slate-500">Çıkış</dt>
            <dd className="font-medium text-rose-700 tabular-nums">{formatMoney(tumCikis)}</dd>
          </div>
          <div className="flex items-baseline gap-1.5">
            <dt className="text-xs text-slate-500">Bugün</dt>
            <dd className="font-medium text-slate-900">{bugunSayisi} hareket</dd>
          </div>
          <div className="flex items-baseline gap-2 sm:border-l sm:border-slate-200 sm:pl-6">
            <dt className="text-xs font-medium text-slate-500">Bakiye</dt>
            <dd className="text-2xl font-semibold tabular-nums">
              <KasaTutar kurus={bakiye} />
            </dd>
          </div>
        </dl>
      </section>

      <YeniIslemPaneli
        kimlik="kasa-yeni-islem"
        aciklama="Bu kasaya cari, banka, çek veya açılış kaydı ekleyin"
        gruplar={PANEL_GRUPLARI}
        onSec={setAktif}
        onYardim={() => setYardim(true)}
      />

      {/* Kasa hareketleri */}
      <section className="mt-5 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-4 py-3">
          <h2 className="text-sm font-semibold text-slate-900">
            Kasa hareketleri <span className="font-normal text-slate-400">({gorunen.length})</span>
          </h2>
          <FiltreCipleri className="max-w-full" secenekler={FILTRELER} deger={filtre} onDegis={setFiltre} />
          <div className="flex w-full flex-wrap items-center gap-2 xl:ml-auto xl:w-auto">
            <label className="relative block min-w-40 flex-1">
              <span className="sr-only">Hareketlerde ara</span>
              <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
              <input ref={araRef} type="search" aria-keyshortcuts="/" className={`${inputClass} py-1.5 pl-9`} placeholder="Belge, açıklama, cari…" value={q} onChange={(e) => setQ(e.target.value)} />
            </label>
            <label className="flex items-center gap-1.5 text-xs text-slate-500">
              <span className="sr-only sm:not-sr-only">Başlangıç</span>
              <TarihInput aria-label="Başlangıç tarihi" className={`${inputClass} w-36 py-1.5`} value={baslangic} onChange={(e) => setBaslangic(e.target.value)} />
            </label>
            <label className="flex items-center gap-1.5 text-xs text-slate-500">
              <span className="sr-only sm:not-sr-only">Bitiş</span>
              <TarihInput aria-label="Bitiş tarihi" className={`${inputClass} w-36 py-1.5`} value={bitis} onChange={(e) => setBitis(e.target.value)} />
            </label>
          </div>
        </div>

        {gorunen.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-slate-500">Seçilen ölçütlere uygun kasa hareketi yok.</p>
        ) : (
          <>
            <table className="hidden w-full text-sm md:table">
              <thead className="bg-slate-50/70 text-left text-xs text-slate-500">
                <tr>
                  <th className="py-2.5 pl-4 font-medium">Tarih</th>
                  <th className="px-3 py-2.5 font-medium">İşlem</th>
                  <th className="px-3 py-2.5 font-medium">Açıklama</th>
                  <th className="px-3 py-2.5 text-right font-medium">Giriş</th>
                  <th className="px-3 py-2.5 text-right font-medium">Çıkış</th>
                  <th className="py-2.5 pr-4 text-right font-medium">Bakiye</th>
                  <th className="w-12" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {kademeli.parca.map((h) => (
                  <tr key={h.id} {...silme.hedef({ tur: 'islem', islemId: h.islemId })} className="hover:bg-slate-50/60">
                    <td className="py-2.5 pl-4 whitespace-nowrap text-slate-600 tabular-nums">{formatTarih(h.tarih)}</td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <KasaIslemSimge tur={h.islemTuru} className="size-8" />
                        <div>
                          <p className="font-medium whitespace-nowrap text-slate-900">{KASA_ISLEM_ETIKET[h.islemTuru]}</p>
                          <p className="font-mono text-xs text-slate-500">
                            {h.belgeNo}
                            <BelgeIsareti islemId={h.islemId} className="ml-1" />
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="max-w-sm px-3 py-2.5 text-slate-600">
                      <p className="truncate">{h.aciklama}</p>
                      {baglanti(h)}
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap text-emerald-700 tabular-nums">{h.giris ? formatMoney(h.giris) : ''}</td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap text-rose-700 tabular-nums">{h.cikis ? formatMoney(h.cikis) : ''}</td>
                    <td className="py-2.5 pr-4 text-right font-medium whitespace-nowrap">
                      <KasaTutar kurus={h.bakiye} />
                    </td>
                    <td className="py-2.5 pr-2 text-right">
                      <SatirMenusu hedef={{ tur: 'islem', islemId: h.islemId }} />
                    </td>
                  </tr>
                ))}
                {devreden != null && filtre === 'hepsi' && !s && kademeli.kalan === 0 && (
                  <tr className="bg-amber-50/40">
                    <td className="py-2.5 pl-4 text-slate-500 tabular-nums">{formatTarih(baslangic)}</td>
                    <td className="px-3 py-2.5 font-medium text-slate-700" colSpan={4}>
                      Devreden bakiye
                    </td>
                    <td className="py-2.5 pr-4 text-right font-medium">
                      <KasaTutar kurus={devreden} />
                    </td>
                    <td />
                  </tr>
                )}
              </tbody>
              <tfoot className="border-t border-slate-200 bg-slate-50/70 text-sm font-semibold text-slate-900">
                <tr>
                  <td className="py-3 pl-4" colSpan={3}>
                    {filtre === 'hepsi' && !s ? 'Dönem toplamı' : 'Listelenen toplam'}
                  </td>
                  <td className="px-3 py-3 text-right text-emerald-700 tabular-nums">{formatMoney(toplamGiris)}</td>
                  <td className="px-3 py-3 text-right text-rose-700 tabular-nums">{formatMoney(toplamCikis)}</td>
                  <td className="py-3 pr-4 text-right">
                    <KasaTutar kurus={aralikta[aralikta.length - 1]?.bakiye ?? devreden ?? 0} />
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>

            <ul className="divide-y divide-slate-100 md:hidden">
              {kademeli.parca.map((h) => (
                <li key={h.id} {...silme.hedef({ tur: 'islem', islemId: h.islemId })} className="flex items-start gap-3 px-4 py-3">
                  <KasaIslemSimge tur={h.islemTuru} className="size-9" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-900">{KASA_ISLEM_ETIKET[h.islemTuru]}</p>
                    <p className="truncate text-xs text-slate-500">
                      {formatTarih(h.tarih)} · <span className="font-mono">{h.belgeNo}</span>
                      <BelgeIsareti islemId={h.islemId} className="ml-1" />
                    </p>
                    {baglanti(h)}
                  </div>
                  <div className="text-right">
                    <p className={`text-sm font-semibold tabular-nums ${h.giris ? 'text-emerald-700' : 'text-rose-700'}`}>
                      {h.giris ? `+ ${formatMoney(h.giris)}` : `− ${formatMoney(h.cikis)}`}
                    </p>
                    <p className="text-xs text-slate-500">
                      Bakiye <KasaTutar kurus={h.bakiye} />
                    </p>
                  </div>
                  <SatirMenusu hedef={{ tur: 'islem', islemId: h.islemId }} className="-mr-2 self-center" />
                </li>
              ))}
              {devreden != null && filtre === 'hepsi' && !s && kademeli.kalan === 0 && (
                <li className="flex justify-between bg-amber-50/40 px-4 py-2.5 text-sm">
                  <span className="font-medium text-slate-700">Devreden bakiye</span>
                  <KasaTutar kurus={devreden} className="font-semibold" />
                </li>
              )}
            </ul>
            <DahaFazlaGoster kalan={kademeli.kalan} onClick={kademeli.dahaFazla} />
          </>
        )}
      </section>

      {aktif && aktif !== 'acilis-fisi' && <KasaIslemModal tur={aktif} kasaId={kasa.id} onClose={kapat} onSaved={kaydedildi} />}
      {aktif === 'acilis-fisi' && (
        <AcilisFisiModal
          hesap={`${kasa.ad} · ${kasa.kod}`}
          mevcutBakiye={store.kasaBakiyesi(kasa.id)}
          belgeNoUret={(t) => store.sonrakiAcilisBelgeNo('kasa', t)}
          kaydet={(d) => {
            store.kasaAcilisFisiKaydet({ kasaId: kasa.id, tarih: d.tarih, belgeNo: d.belgeNo, tutar: d.tutar, aciklama: d.aciklama });
            kaydedildi(`Açılış fişi kaydedildi · ${formatMoney(d.tutar)}`);
          }}
          onClose={kapat}
        />
      )}
      <KisayolYardimi
        open={yardim}
        onClose={() => setYardim(false)}
        sayfa="Kasa sayfasında"
        gruplar={PANEL_GRUPLARI}
        genel={[
          ['Yeni kasa', <Kbd key="y" kisayol={KISAYOL.yeni} />],
          ['Hareketlerde ara', <Kbd key="a" kisayol={KISAYOL.ara} />],
        ]}
        secim={{ ad: 'Kasa', adet: kasalar.length }}
      />
      {yeniKasa && (
        <KasaFormModal
          onClose={() => setYeniKasa(false)}
          onSaved={(k, m) => {
            setYeniKasa(false);
            setKasaId(k.id);
            setBildirim(m);
          }}
        />
      )}

      <Bildirim mesaj={bildirim} onKapat={bildirimiKapat} />
    </div>
  );
}
