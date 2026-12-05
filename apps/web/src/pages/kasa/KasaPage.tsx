import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { KASA_ISLEM_ETIKET, KASA_ISLEM_YON, formatMoney, kasaYuruyenBakiye, type KasaHareket, type KasaIslemTuru } from '@muhasebe/shared';
import { PageHeader } from '@/components/PageHeader';
import { Button, formatTarih, inputClass } from '@/components/form';
import { AcilisFisiModal } from '@/components/AcilisFisiModal';
import { Kbd } from '@/components/Kbd';
import { Modal } from '@/components/Modal';
import { ayniKisayol, kisayolMetni, useKisayollar, type Kisayol } from '@/lib/kisayol';
import { BankIcon, CashIcon, CheckIcon, ChequeIcon, FileIcon, PlusIcon, SearchIcon, UsersIcon } from '@/components/icons';
import { BelgeIsareti, useSilme } from '@/components/silme/SilmeProvider';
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

/**
 * İşlem kısayolları (cari kartıyla aynı kural): harf işlemin baş harfi, Shift aynı harfle ters yönü açar
 * (tahsilat/ödeme, bankadan/bankaya, çek tahsilatı/ödemesi). Açılış fişi cari kartındaki gibi D.
 */
const ISLEM_KISAYOL: Record<Islem, Kisayol> = {
  'cari-tahsilat': { tus: 't' },
  'cari-odeme': { tus: 't', shift: true },
  'bankadan-cekilen': { tus: 'b' },
  'bankaya-yatirilan': { tus: 'b', shift: true },
  'cek-tahsilat': { tus: 'c' },
  'cek-odeme': { tus: 'c', shift: true },
  'acilis-fisi': { tus: 'd' },
};
const YENI_KASA_KISAYOL: Kisayol = { tus: 'y' };
const ARA_KISAYOL: Kisayol = { tus: '/' };
const YARDIM_KISAYOL: Kisayol = { tus: '?' };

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

function filtreUygun(h: KasaHareket, f: Filtre) {
  if (f === 'hepsi') return true;
  if (f === 'giris' || f === 'cikis') return KASA_ISLEM_YON[h.islemTuru] === f;
  return FILTRE_TURLERI[f].includes(h.islemTuru);
}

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

  useEffect(() => {
    if (!bildirim) return;
    const t = setTimeout(() => setBildirim(null), 3500);
    return () => clearTimeout(t);
  }, [bildirim]);

  const kasa = store.kasaById(kasaId) ?? store.varsayilanKasa;
  const kasalar = store.kasalar.filter((k) => k.aktif);

  // Yürüyen bakiye tüm hareketler üzerinden hesaplanır; filtre sadece gösterimi daraltır.
  const hareketler = useMemo(() => (kasa ? kasaYuruyenBakiye(store.kasaHareketleriOf(kasa.id)) : []), [store, kasa]);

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
  const bugun = new Date().toISOString().slice(0, 10);
  const bugunSayisi = hareketler.filter((h) => h.tarih === bugun).length;

  const kapat = useCallback(() => setAktif(null), []);
  const kaydedildi = useCallback((m: string) => {
    setAktif(null);
    setFiltre('hepsi');
    setBildirim(m);
  }, []);

  useKisayollar(
    (k) => {
      if (ayniKisayol(k, YENI_KASA_KISAYOL)) return () => setYeniKasa(true);
      if (!kasa) return undefined;
      if (ayniKisayol(k, YARDIM_KISAYOL)) return () => setYardim(true);
      if (ayniKisayol(k, ARA_KISAYOL)) return () => araRef.current?.focus();
      // 1–9: kasalar arasında geçiş (birden fazla kasa varsa).
      const sira = /^[1-9]$/.test(k.tus) ? Number(k.tus) - 1 : -1;
      const hedefKasa = sira >= 0 && kasalar.length > 1 ? kasalar[sira] : undefined;
      if (hedefKasa) return () => setKasaId(hedefKasa.id);
      const islem = (Object.keys(ISLEM_KISAYOL) as Islem[]).find((t) => ayniKisayol(k, ISLEM_KISAYOL[t]));
      return islem ? () => setAktif(islem) : undefined;
    },
    !aktif && !yeniKasa && !yardim,
  );

  if (!kasa) {
    return (
      <div className="mx-auto max-w-7xl">
        <PageHeader title="Kasa" description="Henüz kasa tanımlı değil." actions={<Button onClick={() => setYeniKasa(true)}>Yeni kasa</Button>} />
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
        description="Nakit giriş-çıkışları ve kasa defteri"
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
              <button
                key={k.id}
                {...silme.hedef({ tur: 'kasa', id: k.id })}
                type="button"
                role="tab"
                aria-selected={secili}
                onClick={() => setKasaId(k.id)}
                className={`flex shrink-0 items-center gap-3 rounded-2xl border px-4 py-2.5 text-left transition ${
                  secili ? 'border-brand-500 bg-white ring-4 ring-brand-500/10' : 'border-slate-200 bg-white/60 hover:bg-white'
                }`}
              >
                <span className={`grid size-8 place-items-center rounded-xl ${secili ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-500'}`}>
                  <CashIcon className="size-4" />
                </span>
                <span>
                  <span className="block text-sm font-medium text-slate-900">{k.ad}</span>
                  <span className="block text-xs text-slate-500 tabular-nums">{formatMoney(store.kasaBakiyesi(k.id))}</span>
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Kasa özeti */}
      <section className="relative overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
        <div className="pointer-events-none absolute -top-24 -right-24 size-64 rounded-full bg-amber-400/15 blur-3xl" />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-4">
            <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-sm">
              <CashIcon className="size-7" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">{kasa.ad}</h2>
                {kasa.varsayilan && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 ring-1 ring-amber-500/20 ring-inset">Varsayılan</span>}
              </div>
              <p className="mt-0.5 font-mono text-sm text-slate-500">
                {kasa.kod} · {kasa.paraBirimi}
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-200/70 ring-inset sm:grid-cols-4 sm:gap-4 sm:p-4 lg:w-[36rem]">
            <Rakam label="Toplam giriş" value={<span className="text-emerald-700">{formatMoney(tumGiris)}</span>} />
            <Rakam label="Toplam çıkış" value={<span className="text-rose-700">{formatMoney(tumCikis)}</span>} />
            <Rakam label="Bugün" value={`${bugunSayisi} hareket`} />
            <Rakam label="Kasa bakiyesi" value={<KasaTutar kurus={bakiye} />} vurgulu />
          </div>
        </div>
      </section>

      {/* Yeni işlem */}
      <section aria-labelledby="kasa-yeni-islem" className="mt-5 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
          <div className="min-w-0">
            <h2 id="kasa-yeni-islem" className="text-sm font-semibold text-slate-900">
              Yeni işlem
            </h2>
            <p className="text-xs text-slate-500">Bu kasaya cari, banka, çek veya açılış kaydı ekleyin</p>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <span className="hidden items-center gap-3 text-[11px] text-slate-500 sm:flex">
              <span className="flex items-center gap-1.5">
                <YonIsareti giris /> Kasaya giriş
              </span>
              <span className="flex items-center gap-1.5">
                <YonIsareti giris={false} /> Kasadan çıkış
              </span>
            </span>
            <button
              type="button"
              onClick={() => setYardim(true)}
              className="hidden items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 ring-1 ring-slate-200 transition ring-inset hover:bg-slate-50 hover:text-slate-800 pointer-fine:inline-flex"
            >
              Klavye kısayolları
              <Kbd kisayol={YARDIM_KISAYOL} />
            </button>
          </div>
        </div>
        <div className="grid gap-px bg-slate-100 sm:grid-cols-2 lg:grid-cols-4">
          {ISLEM_GRUPLARI.map((g) => (
            <div key={g.baslik} className="bg-white p-3 sm:p-4">
              <div className="mb-2.5 flex items-center gap-2.5 px-1">
                <span className={`grid size-8 shrink-0 place-items-center rounded-lg bg-gradient-to-br text-white shadow-sm ${g.tone}`}>
                  <g.icon className="size-4" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-sm leading-tight font-semibold text-slate-900">{g.baslik}</h3>
                  <p className="truncate text-xs text-slate-500">{g.aciklama}</p>
                </div>
              </div>
              <ul className="grid grid-cols-2 gap-x-2 gap-y-0.5 sm:grid-cols-1">
                {g.islemler.map(([t, etiket]) => {
                  const k = ISLEM_KISAYOL[t];
                  const giris = islemYonu(t) === 'giris';
                  const ipucu = t === 'acilis-fisi' ? 'Açılış bakiyesi, karşı hesap yok' : giris ? 'Kasaya giriş' : 'Kasadan çıkış';
                  return (
                    <li key={t}>
                      <button
                        type="button"
                        onClick={() => setAktif(t)}
                        title={`${etiket} · ${ipucu} (${kisayolMetni(k)})`}
                        aria-keyshortcuts={kisayolMetni(k)}
                        className="group flex h-9 w-full items-center gap-2.5 rounded-lg px-2 text-left text-sm text-slate-700 transition outline-none hover:bg-slate-50 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-brand-500/40"
                      >
                        <YonIsareti giris={giris} acilis={t === 'acilis-fisi'} />
                        <span className="min-w-0 flex-1 truncate">{etiket}</span>
                        <Kbd kisayol={k} className="hidden opacity-70 group-hover:opacity-100 pointer-fine:inline-flex" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* Kasa hareketleri */}
      <section className="mt-5 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-4 py-3">
          <h2 className="text-sm font-semibold text-slate-900">
            Kasa hareketleri <span className="font-normal text-slate-400">({gorunen.length})</span>
          </h2>
          <div className="flex max-w-full gap-1.5 overflow-x-auto">
            {FILTRELER.map(([k, l]) => (
              <button
                key={k}
                type="button"
                onClick={() => setFiltre(k)}
                aria-pressed={filtre === k}
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium ${filtre === k ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
              >
                {l}
              </button>
            ))}
          </div>
          <div className="flex w-full flex-wrap items-center gap-2 xl:ml-auto xl:w-auto">
            <label className="relative block min-w-40 flex-1">
              <span className="sr-only">Hareketlerde ara</span>
              <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
              <input ref={araRef} type="search" aria-keyshortcuts="/" className={`${inputClass} py-1.5 pl-9`} placeholder="Belge, açıklama, cari…" value={q} onChange={(e) => setQ(e.target.value)} />
            </label>
            <label className="flex items-center gap-1.5 text-xs text-slate-500">
              <span className="sr-only sm:not-sr-only">Başlangıç</span>
              <input type="date" aria-label="Başlangıç tarihi" className={`${inputClass} w-36 py-1.5`} value={baslangic} onChange={(e) => setBaslangic(e.target.value)} />
            </label>
            <label className="flex items-center gap-1.5 text-xs text-slate-500">
              <span className="sr-only sm:not-sr-only">Bitiş</span>
              <input type="date" aria-label="Bitiş tarihi" className={`${inputClass} w-36 py-1.5`} value={bitis} onChange={(e) => setBitis(e.target.value)} />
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
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {devreden != null && (
                  <tr className="bg-amber-50/40">
                    <td className="py-2.5 pl-4 text-slate-500 tabular-nums">{formatTarih(baslangic)}</td>
                    <td className="px-3 py-2.5 font-medium text-slate-700" colSpan={4}>
                      Devreden bakiye
                    </td>
                    <td className="py-2.5 pr-4 text-right font-medium">
                      <KasaTutar kurus={devreden} />
                    </td>
                  </tr>
                )}
                {gorunen.map((h) => (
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
                  </tr>
                ))}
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
                </tr>
              </tfoot>
            </table>

            <ul className="divide-y divide-slate-100 md:hidden">
              {devreden != null && (
                <li className="flex justify-between bg-amber-50/40 px-4 py-2.5 text-sm">
                  <span className="font-medium text-slate-700">Devreden bakiye</span>
                  <KasaTutar kurus={devreden} className="font-semibold" />
                </li>
              )}
              {gorunen.map((h) => (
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
                    <p className="text-[11px] text-slate-500">
                      Bakiye <KasaTutar kurus={h.bakiye} />
                    </p>
                  </div>
                </li>
              ))}
            </ul>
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
      <Modal open={yardim} onClose={() => setYardim(false)} title="Klavye kısayolları" subtitle="Kasa sayfasında, bir pencere açık değilken çalışır" size="lg">
        <div className="grid gap-4 text-sm sm:grid-cols-2">
          {ISLEM_GRUPLARI.map((g) => (
            <KisayolGrubu
              key={g.baslik}
              baslik={g.baslik}
              satirlar={g.islemler.map(([t, etiket]) => [etiket, <Kbd key={t} kisayol={ISLEM_KISAYOL[t]} />])}
            />
          ))}
          <KisayolGrubu
            baslik="Genel"
            satirlar={[
              ['Yeni kasa', <Kbd key="y" kisayol={YENI_KASA_KISAYOL} />],
              ['Hareketlerde ara', <Kbd key="a" kisayol={ARA_KISAYOL} />],
              ...(kasalar.length > 1
                ? ([[`Kasa seç (1–${Math.min(kasalar.length, 9)})`, <Kbd key="s">1…{Math.min(kasalar.length, 9)}</Kbd>]] as [string, ReactNode][])
                : []),
              ['Bu listeyi aç', <Kbd key="?" kisayol={YARDIM_KISAYOL} />],
              ['Açık pencereyi kapat', <Kbd key="esc">Esc</Kbd>],
            ]}
          />
          <p className="text-xs text-slate-500 sm:col-span-2">
            Kural: harf işlemin baş harfidir, <b>Shift</b> ile aynı harf ters yönü açar (tahsilat/ödeme, bankadan çekilen/bankaya yatırılan, çek
            tahsilatı/ödemesi). Türkçe harfler de çalışır (Ç = C).
          </p>
        </div>
      </Modal>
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

      {bildirim && (
        <div role="status" className="login-enter fixed bottom-5 left-1/2 z-[60] flex -translate-x-1/2 items-center gap-2 rounded-full bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-xl">
          <span className="grid size-5 place-items-center rounded-full bg-emerald-500">
            <CheckIcon className="size-3.5" />
          </span>
          {bildirim}
        </div>
      )}
    </div>
  );
}

function Rakam({ label, value, vurgulu }: { label: string; value: ReactNode; vurgulu?: boolean }) {
  return (
    <div className="min-w-0">
      <p className="truncate text-[11px] font-medium text-slate-500">{label}</p>
      <p className={`truncate font-semibold tabular-nums ${vurgulu ? 'text-base sm:text-lg' : 'text-sm text-slate-900 sm:text-base'}`}>{value}</p>
    </div>
  );
}

/** İşlem yönü: yeşil artı = kasaya giriş, kırmızı eksi = kasadan çıkış; açılış fişi turuncu. */
function YonIsareti({ giris, acilis }: { giris: boolean; acilis?: boolean }) {
  const renk = acilis ? 'bg-amber-100 text-amber-700' : giris ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700';
  return (
    <span aria-hidden className={`grid size-4 shrink-0 place-items-center rounded-full text-[11px] leading-none font-bold ${renk}`}>
      {giris ? '+' : '−'}
    </span>
  );
}

function KisayolGrubu({ baslik, satirlar }: { baslik: string; satirlar: [string, ReactNode][] }) {
  return (
    <div>
      <p className="mb-1 text-xs font-semibold tracking-wide text-slate-400 uppercase">{baslik}</p>
      <ul className="divide-y divide-slate-100 rounded-xl ring-1 ring-slate-200">
        {satirlar.map(([etiket, tus]) => (
          <li key={etiket} className="flex items-center justify-between gap-3 px-3 py-2">
            <span className="text-slate-700">{etiket}</span>
            {tus}
          </li>
        ))}
      </ul>
    </div>
  );
}
