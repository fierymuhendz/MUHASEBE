import { TarihInput } from '@/components/TarihInput';
import { useCallback, useMemo, useRef, useState, type ComponentType } from 'react';
import { Link } from 'react-router-dom';
import { BANKA_ISLEM_ETIKET, BANKA_ISLEM_YON, BANKA_MASRAF_ETIKET, formatMoney, kasaYuruyenBakiye, type BankaHareket, type BankaIslemTuru } from '@muhasebe/shared';
import { PageHeader } from '@/components/PageHeader';
import { Button, formatTarih, inputClass } from '@/components/form';
import { AcilisFisiModal } from '@/components/AcilisFisiModal';
import { YonIsareti, type IslemYonu } from '@/components/IslemMenusu';
import { Bildirim } from '@/components/islem/Bildirim';
import { KisayolYardimi } from '@/components/islem/KisayolYardimi';
import { DahaFazlaGoster, useKademeli } from '@/components/islem/KademeliListe';
import { FiltreCipleri, hareketFiltreUygun } from '@/components/islem/hareketFiltre';
import { YeniIslemPaneli, type IslemGrubu as PanelGrubu } from '@/components/islem/YeniIslemPaneli';
import { useIslemKisayollari } from '@/components/islem/useIslemKisayollari';
import { Kbd } from '@/components/Kbd';
import { kisayolMetni, type Kisayol } from '@/lib/kisayol';
import { KISAYOL } from '@/lib/kisayolHaritasi';
import { BankIcon, CashIcon, CheckIcon, CopyIcon, FileIcon, PercentIcon, PlusIcon, SearchIcon, SwapIcon, UsersIcon } from '@/components/icons';
import { BelgeIsareti, SatirMenusu, useSilme } from '@/components/silme/SilmeProvider';
import { useCariStore } from '@/data/cariStore';
import { cariAdi, trLower } from '../cari/cariUi';
import { BankaHesapFormModal } from './forms/BankaHesapFormModal';
import { BankaIslemModal, type BankaIslem } from './forms/BankaIslemModal';
import { BankaIslemSimge, BankaTutar } from './bankaUi';

/** Banka sayfasındaki işlem düğmeleri: banka işlem formları + yalnızca bu hesabı etkileyen açılış fişi. */
type Islem = BankaIslem | 'acilis-fisi';

interface IslemGrubu {
  baslik: string;
  aciklama: string;
  icon: ComponentType<{ className?: string }>;
  tone: string;
  /** [işlem, etiket, yön, açıklama] */
  islemler: [Islem, string, IslemYonu, string][];
}

const ISLEM_GRUPLARI: IslemGrubu[] = [
  {
    baslik: 'Havale / EFT',
    aciklama: 'Cari ekstresine yansır',
    icon: UsersIcon,
    tone: 'from-emerald-400 to-teal-500',
    islemler: [
      ['gelen-havale', 'Gelen havale', 'giris', 'Cariden tahsilat'],
      ['giden-havale', 'Giden havale', 'cikis', 'Cariye ödeme'],
    ],
  },
  {
    baslik: 'Kasa',
    aciklama: 'Kasa defterine de yazılır',
    icon: CashIcon,
    tone: 'from-amber-400 to-orange-500',
    islemler: [
      ['para-yatirma', 'Para yatırma', 'giris', 'Kasadan hesaba'],
      ['para-cekme', 'Para çekme', 'cikis', 'Hesaptan kasaya'],
    ],
  },
  {
    baslik: 'Virman',
    aciklama: 'Kendi hesaplarımız arası',
    icon: SwapIcon,
    tone: 'from-violet-500 to-indigo-500',
    islemler: [['virman', 'Hesaplar arası virman', 'transfer', 'Bir hesaptan diğerine']],
  },
  {
    baslik: 'Masraf',
    aciklama: 'Ücret, komisyon, BSMV, faiz',
    icon: PercentIcon,
    tone: 'from-slate-500 to-slate-700',
    islemler: [['masraf', 'Masraf / komisyon', 'cikis', 'Hesaptan kesilen']],
  },
  {
    baslik: 'Hesap',
    aciklama: 'Yalnızca bu hesaba yazılır',
    icon: FileIcon,
    tone: 'from-sky-500 to-indigo-500',
    islemler: [['acilis-fisi', 'Açılış fişi', 'acilis', 'Açılış bakiyesi, karşı hesap yok']],
  },
];

/** Kısayollar ortak haritadan gelir (`lib/kisayolHaritasi.ts`): aynı tuş Kasa ve Cari kartında da aynı işlemi açar. */
const ISLEM_KISAYOL: Record<Islem, Kisayol> = {
  'gelen-havale': KISAYOL.gelenHavale,
  'giden-havale': KISAYOL.gidenHavale,
  'para-yatirma': KISAYOL.paraYatirma,
  'para-cekme': KISAYOL.paraCekme,
  virman: KISAYOL.virman,
  masraf: KISAYOL.masraf,
  'acilis-fisi': KISAYOL.acilisFisi,
};
const YENI_HESAP_KISAYOL = KISAYOL.yeni;

const PANEL_GRUPLARI: PanelGrubu<Islem>[] = ISLEM_GRUPLARI.map((g, i) => ({
  baslik: g.baslik,
  aciklama: g.aciklama,
  icon: g.icon,
  tone: g.tone,
  sinif: i === ISLEM_GRUPLARI.length - 1 ? 'sm:last:col-span-2' : '',
  ogeler: g.islemler.map(([t, etiket, yon, ipucu]) => ({ id: t, etiket, kisayol: ISLEM_KISAYOL[t], ipucu, isaret: <YonIsareti yon={yon} /> })),
}));

type Filtre = 'hepsi' | 'giris' | 'cikis' | 'kasa' | 'cari' | 'virman' | 'masraf';
const FILTRELER: [Filtre, string][] = [
  ['hepsi', 'Tümü'],
  ['giris', 'Girişler'],
  ['cikis', 'Çıkışlar'],
  ['kasa', 'Kasa'],
  ['cari', 'Havale/EFT'],
  ['virman', 'Virman'],
  ['masraf', 'Masraf'],
];
const FILTRE_TURLERI: Record<'kasa' | 'cari' | 'virman' | 'masraf', BankaIslemTuru[]> = {
  kasa: ['para-yatirma', 'para-cekme'],
  cari: ['gelen-havale', 'giden-havale'],
  virman: ['virman-gelen', 'virman-giden'],
  masraf: ['masraf'],
};

const filtreUygun = (h: BankaHareket, f: Filtre) => hareketFiltreUygun(h.islemTuru, BANKA_ISLEM_YON[h.islemTuru], f, FILTRE_TURLERI);

export function BankaPage() {
  const store = useCariStore();
  const silme = useSilme();
  const [hesapId, setHesapId] = useState(() => store.varsayilanBanka?.id ?? '');
  const [aktif, setAktif] = useState<Islem | null>(null);
  const [yeniHesap, setYeniHesap] = useState(false);
  const [filtre, setFiltre] = useState<Filtre>('hepsi');
  const [baslangic, setBaslangic] = useState('');
  const [bitis, setBitis] = useState('');
  const [q, setQ] = useState('');
  const [bildirim, setBildirim] = useState<string | null>(null);
  const [kopyalandi, setKopyalandi] = useState(false);
  const [yardim, setYardim] = useState(false);
  const araRef = useRef<HTMLInputElement>(null);

  const bildirimiKapat = useCallback(() => setBildirim(null), []);

  const hesaplar = store.bankaHesaplari.filter((b) => b.aktif);
  const hesap = store.bankaById(hesapId) ?? store.varsayilanBanka;

  // Yürüyen bakiye tüm hareketler üzerinden; filtre yalnızca gösterimi daraltır.
  const hareketler = useMemo(() => (hesap ? kasaYuruyenBakiye(store.bankaHareketleriOf(hesap.id)) : []), [store.bankaHareketleri, hesap]);

  const s = trLower(q.trim());
  const aralikta = hareketler.filter((h) => (!baslangic || h.tarih >= baslangic) && (!bitis || h.tarih <= bitis));
  const devreden = baslangic ? hareketler.filter((h) => h.tarih < baslangic).reduce((t, h) => t + h.giris - h.cikis, 0) : null;
  const gorunen = aralikta.filter((h) => {
    if (!filtreUygun(h, filtre)) return false;
    if (!s) return true;
    const cari = store.cariById(h.cariId);
    return trLower(`${h.belgeNo} ${h.aciklama} ${BANKA_ISLEM_ETIKET[h.islemTuru]} ${cari ? cariAdi(cari) : ''} ${h.masrafTuru ? BANKA_MASRAF_ETIKET[h.masrafTuru] : ''}`).includes(s);
  });
  const toplamGiris = gorunen.reduce((t, h) => t + h.giris, 0);
  const toplamCikis = gorunen.reduce((t, h) => t + h.cikis, 0);

  const bakiye = hareketler[hareketler.length - 1]?.bakiye ?? 0;
  const tumGiris = hareketler.reduce((t, h) => t + h.giris, 0);
  const tumCikis = hareketler.reduce((t, h) => t + h.cikis, 0);
  const tumMasraf = hareketler.reduce((t, h) => (h.islemTuru === 'masraf' ? t + h.cikis : t), 0);

  const kapat = useCallback(() => setAktif(null), []);
  const kaydedildi = useCallback((m: string) => {
    setAktif(null);
    setFiltre('hepsi');
    setBildirim(m);
  }, []);

  const hesapEklendi = (id: string, m: string) => {
    setYeniHesap(false);
    setHesapId(id);
    setBildirim(m);
  };

  // En yeni işlem en üstte. Yürüyen bakiye eskiden yeniye hesaplandığı için her satırda doğru kalır;
  // dönem başındaki devreden bakiye satırı listenin en altında, tüm satırlar gösterilince görünür.
  const kademeli = useKademeli([...gorunen].reverse(), `${hesap?.id}|${filtre}|${baslangic}|${bitis}|${q}`);

  useIslemKisayollari<Islem>({
    etkin: !aktif && !yeniHesap && !yardim,
    islemlerAcik: !!hesap,
    islemler: ISLEM_KISAYOL,
    islemAc: setAktif,
    yeni: () => setYeniHesap(true),
    ara: () => araRef.current?.focus(),
    yardim: () => setYardim(true),
    sira: { adet: hesaplar.length, sec: (i) => hesaplar[i] && setHesapId(hesaplar[i].id) },
  });

  if (!hesap) {
    return (
      <div className="mx-auto max-w-7xl">
        <PageHeader title="Banka" actions={<Button onClick={() => setYeniHesap(true)}>Yeni hesap</Button>} />
        {yeniHesap && <BankaHesapFormModal onClose={() => setYeniHesap(false)} onSaved={(h, m) => hesapEklendi(h.id, m)} />}
      </div>
    );
  }

  async function ibanKopyala() {
    try {
      if (!hesap?.iban) return;
      await navigator.clipboard.writeText(hesap.iban.replace(/\s+/g, ''));
      setKopyalandi(true);
      setTimeout(() => setKopyalandi(false), 1500);
    } catch {
      /* pano erişimi yoksa sessiz geç */
    }
  }

  function baglanti(h: BankaHareket) {
    const cari = store.cariById(h.cariId);
    if (cari)
      return (
        <Link to={`/cari/${cari.id}`} className="text-xs font-medium text-brand-600 hover:underline">
          Cari: {cariAdi(cari)}
        </Link>
      );
    const kasa = store.kasaById(h.kasaId);
    if (kasa)
      return (
        <Link to="/kasa" className="text-xs font-medium text-amber-700 hover:underline">
          Kasa: {kasa.ad}
        </Link>
      );
    const karsi = store.bankaById(h.karsiBankaHesapId);
    if (karsi)
      return (
        <button type="button" onClick={() => setHesapId(karsi.id)} className="text-xs font-medium text-violet-700 hover:underline">
          {h.islemTuru === 'virman-giden' ? 'Alan' : 'Gönderen'}: {karsi.ad}
        </button>
      );
    if (h.masrafTuru) return <p className="truncate text-xs text-slate-500">{BANKA_MASRAF_ETIKET[h.masrafTuru]}</p>;
    return null;
  }

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="Banka"
        actions={
          <Button variant="secondary" onClick={() => setYeniHesap(true)} title={`Yeni hesap (${kisayolMetni(YENI_HESAP_KISAYOL)})`} aria-keyshortcuts={kisayolMetni(YENI_HESAP_KISAYOL)}>
            <PlusIcon className="size-4" />
            Yeni hesap
            <Kbd kisayol={YENI_HESAP_KISAYOL} className="hidden pointer-fine:inline-flex" />
          </Button>
        }
      />

      {/* Hesaplar */}
      <div role="tablist" aria-label="Banka hesapları" className="-mx-1 mb-4 flex gap-3 overflow-x-auto px-1 pt-1 pb-2">
        {hesaplar.map((b) => {
          const secili = b.id === hesap.id;
          return (
            <div
              key={b.id}
              {...silme.hedef({ tur: 'banka-hesabi', id: b.id })}
              className={`relative w-60 shrink-0 rounded-2xl border bg-white transition sm:w-64 ${secili ? 'border-brand-500 ring-4 ring-brand-500/10' : 'border-slate-200 opacity-80 hover:opacity-100'}`}
            >
              <button type="button" role="tab" aria-selected={secili} onClick={() => setHesapId(b.id)} className="flex w-full flex-col gap-3 rounded-2xl p-4 pr-12 text-left">
                <span className="flex items-center gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
                    <BankIcon className="size-[18px]" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-slate-900">{b.banka}</span>
                    <span className="block truncate text-xs text-slate-500">
                      {b.sube ?? '—'} · {b.kod}
                    </span>
                  </span>
                </span>
                <span className="flex items-end justify-between gap-2">
                  <span className="truncate font-mono text-xs text-slate-400">{b.iban ? `…${b.iban.replace(/\s+/g, '').slice(-6)}` : b.hesapNo ? `No ${b.hesapNo}` : 'IBAN yok'}</span>
                  <BankaTutar kurus={store.bankaBakiyesi(b.id)} className="text-base font-semibold" />
                </span>
              </button>
              <SatirMenusu hedef={{ tur: 'banka-hesabi', id: b.id }} className="absolute top-2 right-2" />
            </div>
          );
        })}
        <button
          type="button"
          onClick={() => setYeniHesap(true)}
          className="grid w-40 shrink-0 place-items-center rounded-2xl border border-dashed border-slate-300 bg-white/50 p-4 text-sm font-medium text-slate-500 transition hover:border-brand-500 hover:text-brand-700"
        >
          <span className="flex flex-col items-center gap-1.5">
            <PlusIcon className="size-5" />
            Hesap ekle
          </span>
        </button>
      </div>

      {/* Hesap özeti */}
      <section className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 shadow-sm sm:flex-row sm:items-center sm:gap-6">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
            <BankIcon className="size-5" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-base font-semibold text-slate-900">{hesap.ad}</h2>
              {hesap.varsayilan && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">Varsayılan</span>}
            </div>
            <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
              {hesap.iban ? (
                <>
                  <span className="font-mono">{hesap.iban}</span>
                  <button type="button" onClick={ibanKopyala} className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-brand-600 hover:bg-brand-50" aria-label="IBAN'ı kopyala">
                    {kopyalandi ? <CheckIcon className="size-3.5" /> : <CopyIcon className="size-3.5" />}
                    {kopyalandi ? 'Kopyalandı' : 'Kopyala'}
                  </button>
                </>
              ) : (
                <span className="text-slate-400">IBAN girilmemiş</span>
              )}
              <span className="font-mono">
                {hesap.kod}
                {hesap.hesapNo ? ` · Hesap no ${hesap.hesapNo}` : ''} · {hesap.paraBirimi} vadesiz
              </span>
            </div>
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
            <dt className="text-xs text-slate-500">Masraf</dt>
            <dd className="font-medium text-slate-900 tabular-nums">{formatMoney(tumMasraf)}</dd>
          </div>
          <div className="flex items-baseline gap-2 sm:border-l sm:border-slate-200 sm:pl-6">
            <dt className="text-xs font-medium text-slate-500">Bakiye</dt>
            <dd className="text-2xl font-semibold tabular-nums">
              <BankaTutar kurus={bakiye} />
            </dd>
          </div>
        </dl>
      </section>

      <YeniIslemPaneli
        kimlik="banka-yeni-islem"
        aciklama="Bu hesaba havale, kasa, virman, masraf veya açılış kaydı ekleyin"
        gruplar={PANEL_GRUPLARI}
        onSec={setAktif}
        onYardim={() => setYardim(true)}
      />

      {/* Banka hareketleri */}
      <section className="mt-5 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-4 py-3">
          <h2 className="text-sm font-semibold text-slate-900">
            Hesap hareketleri <span className="font-normal text-slate-400">({gorunen.length})</span>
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
          <p className="px-4 py-10 text-center text-sm text-slate-500">Seçilen ölçütlere uygun banka hareketi yok.</p>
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
                        <BankaIslemSimge tur={h.islemTuru} className="size-8" />
                        <div>
                          <p className="font-medium whitespace-nowrap text-slate-900">{BANKA_ISLEM_ETIKET[h.islemTuru]}</p>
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
                      <BankaTutar kurus={h.bakiye} />
                    </td>
                    <td className="py-2.5 pr-2 text-right">
                      <SatirMenusu hedef={{ tur: 'islem', islemId: h.islemId }} />
                    </td>
                  </tr>
                ))}
                {devreden != null && filtre === 'hepsi' && !s && kademeli.kalan === 0 && (
                  <tr className="bg-sky-50/40">
                    <td className="py-2.5 pl-4 text-slate-500 tabular-nums">{formatTarih(baslangic)}</td>
                    <td className="px-3 py-2.5 font-medium text-slate-700" colSpan={4}>
                      Devreden bakiye
                    </td>
                    <td className="py-2.5 pr-4 text-right font-medium">
                      <BankaTutar kurus={devreden} />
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
                    <BankaTutar kurus={aralikta[aralikta.length - 1]?.bakiye ?? devreden ?? 0} />
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>

            <ul className="divide-y divide-slate-100 md:hidden">
              {kademeli.parca.map((h) => (
                <li key={h.id} {...silme.hedef({ tur: 'islem', islemId: h.islemId })} className="flex items-start gap-3 px-4 py-3">
                  <BankaIslemSimge tur={h.islemTuru} className="size-9" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-900">{BANKA_ISLEM_ETIKET[h.islemTuru]}</p>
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
                      Bakiye <BankaTutar kurus={h.bakiye} />
                    </p>
                  </div>
                  <SatirMenusu hedef={{ tur: 'islem', islemId: h.islemId }} className="-mr-2 self-center" />
                </li>
              ))}
              {devreden != null && filtre === 'hepsi' && !s && kademeli.kalan === 0 && (
                <li className="flex justify-between bg-sky-50/40 px-4 py-2.5 text-sm">
                  <span className="font-medium text-slate-700">Devreden bakiye</span>
                  <BankaTutar kurus={devreden} className="font-semibold" />
                </li>
              )}
            </ul>
            <DahaFazlaGoster kalan={kademeli.kalan} onClick={kademeli.dahaFazla} />
          </>
        )}
      </section>

      {aktif && aktif !== 'acilis-fisi' && <BankaIslemModal tur={aktif} bankaHesapId={hesap.id} onClose={kapat} onSaved={kaydedildi} />}
      {aktif === 'acilis-fisi' && (
        <AcilisFisiModal
          hesap={`${hesap.ad} · ${hesap.kod}`}
          mevcutBakiye={store.bankaBakiyesi(hesap.id)}
          belgeNoUret={(t) => store.sonrakiAcilisBelgeNo('banka', t)}
          kaydet={(d) => {
            store.bankaAcilisFisiKaydet({ bankaHesapId: hesap.id, tarih: d.tarih, belgeNo: d.belgeNo, tutar: d.tutar, aciklama: d.aciklama });
            kaydedildi(`Açılış fişi kaydedildi · ${formatMoney(d.tutar)}`);
          }}
          onClose={kapat}
        />
      )}
      {yeniHesap && <BankaHesapFormModal onClose={() => setYeniHesap(false)} onSaved={(h, m) => hesapEklendi(h.id, m)} />}
      <KisayolYardimi
        open={yardim}
        onClose={() => setYardim(false)}
        sayfa="Banka sayfasında"
        gruplar={PANEL_GRUPLARI}
        genel={[
          ['Yeni hesap', <Kbd key="y" kisayol={KISAYOL.yeni} />],
          ['Hareketlerde ara', <Kbd key="a" kisayol={KISAYOL.ara} />],
        ]}
        secim={{ ad: 'Hesap', adet: hesaplar.length }}
      />

      <Bildirim mesaj={bildirim} onKapat={bildirimiKapat} />
    </div>
  );
}
