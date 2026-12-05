import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { BANKA_ISLEM_ETIKET, BANKA_ISLEM_YON, BANKA_MASRAF_ETIKET, formatMoney, kasaYuruyenBakiye, type BankaHareket, type BankaIslemTuru } from '@muhasebe/shared';
import { PageHeader } from '@/components/PageHeader';
import { Button, formatTarih, inputClass } from '@/components/form';
import { AcilisFisiModal } from '@/components/AcilisFisiModal';
import { KisayolGrubu, YonIsareti, type IslemYonu } from '@/components/IslemMenusu';
import { Kbd } from '@/components/Kbd';
import { Modal } from '@/components/Modal';
import { ayniKisayol, kisayolMetni, useKisayollar, type Kisayol } from '@/lib/kisayol';
import { BankIcon, CashIcon, CheckIcon, CopyIcon, FileIcon, PercentIcon, PlusIcon, SearchIcon, SwapIcon, UsersIcon } from '@/components/icons';
import { BelgeIsareti, useSilme } from '@/components/silme/SilmeProvider';
import { useCariStore } from '@/data/cariStore';
import { cariAdi, trLower } from '../cari/cariUi';
import { BankaHesapFormModal } from './forms/BankaHesapFormModal';
import { BankaIslemModal, type BankaIslem } from './forms/BankaIslemModal';
import { BankaIslemSimge, BankaTutar, bankaRenk } from './bankaUi';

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

/**
 * İşlem kısayolları (cari kartı ve kasa sayfasıyla aynı kural): harf işlemin baş harfi, Shift aynı harfle
 * ters yönü açar (gelen/giden havale, para yatırma/çekme). Açılış fişi her yerde D.
 */
const ISLEM_KISAYOL: Record<Islem, Kisayol> = {
  'gelen-havale': { tus: 'g' },
  'giden-havale': { tus: 'g', shift: true },
  'para-yatirma': { tus: 'p' },
  'para-cekme': { tus: 'p', shift: true },
  virman: { tus: 'v' },
  masraf: { tus: 'm' },
  'acilis-fisi': { tus: 'd' },
};
const YENI_HESAP_KISAYOL: Kisayol = { tus: 'y' };
const ARA_KISAYOL: Kisayol = { tus: '/' };
const YARDIM_KISAYOL: Kisayol = { tus: '?' };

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

function filtreUygun(h: BankaHareket, f: Filtre) {
  if (f === 'hepsi') return true;
  if (f === 'giris' || f === 'cikis') return BANKA_ISLEM_YON[h.islemTuru] === f;
  return FILTRE_TURLERI[f].includes(h.islemTuru);
}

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

  useEffect(() => {
    if (!bildirim) return;
    const t = setTimeout(() => setBildirim(null), 3500);
    return () => clearTimeout(t);
  }, [bildirim]);

  const hesaplar = store.bankaHesaplari.filter((b) => b.aktif);
  const hesap = store.bankaById(hesapId) ?? store.varsayilanBanka;
  const toplamBakiye = hesaplar.reduce((t, b) => t + store.bankaBakiyesi(b.id), 0);

  // Yürüyen bakiye tüm hareketler üzerinden; filtre yalnızca gösterimi daraltır.
  const hareketler = useMemo(() => (hesap ? kasaYuruyenBakiye(store.bankaHareketleriOf(hesap.id)) : []), [store, hesap]);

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

  useKisayollar(
    (k) => {
      if (ayniKisayol(k, YENI_HESAP_KISAYOL)) return () => setYeniHesap(true);
      if (!hesap) return undefined;
      if (ayniKisayol(k, YARDIM_KISAYOL)) return () => setYardim(true);
      if (ayniKisayol(k, ARA_KISAYOL)) return () => araRef.current?.focus();
      // 1–9: hesaplar arasında geçiş (birden fazla hesap varsa).
      const sira = /^[1-9]$/.test(k.tus) ? Number(k.tus) - 1 : -1;
      const hedefHesap = sira >= 0 && hesaplar.length > 1 ? hesaplar[sira] : undefined;
      if (hedefHesap) return () => setHesapId(hedefHesap.id);
      const islem = (Object.keys(ISLEM_KISAYOL) as Islem[]).find((t) => ayniKisayol(k, ISLEM_KISAYOL[t]));
      return islem ? () => setAktif(islem) : undefined;
    },
    !aktif && !yeniHesap && !yardim,
  );

  if (!hesap) {
    return (
      <div className="mx-auto max-w-7xl">
        <PageHeader title="Banka" description="Henüz banka hesabı tanımlı değil." actions={<Button onClick={() => setYeniHesap(true)}>Yeni hesap</Button>} />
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
        description={`${hesaplar.length} hesap · toplam ${formatMoney(toplamBakiye)}`}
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
            <button
              key={b.id}
              {...silme.hedef({ tur: 'banka-hesabi', id: b.id })}
              type="button"
              role="tab"
              aria-selected={secili}
              onClick={() => setHesapId(b.id)}
              className={`flex w-60 shrink-0 flex-col gap-3 rounded-2xl border bg-white p-4 text-left transition sm:w-64 ${
                secili ? 'border-brand-500 ring-4 ring-brand-500/10' : 'border-slate-200 opacity-80 hover:opacity-100'
              }`}
            >
              <span className="flex items-center gap-3">
                <span className={`grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white shadow-sm ${bankaRenk(b.banka)}`}>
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
                <span className="truncate font-mono text-[11px] text-slate-400">{b.iban ? `…${b.iban.replace(/\s+/g, '').slice(-6)}` : b.hesapNo ? `No ${b.hesapNo}` : 'IBAN yok'}</span>
                <BankaTutar kurus={store.bankaBakiyesi(b.id)} className="text-base font-semibold" />
              </span>
            </button>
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
      <section className="relative overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
        <div className="pointer-events-none absolute -top-24 -right-24 size-64 rounded-full bg-sky-400/15 blur-3xl" />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-4">
            <span className={`grid size-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-white shadow-sm ${bankaRenk(hesap.banka)}`}>
              <BankIcon className="size-7" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">{hesap.ad}</h2>
                {hesap.varsayilan && <span className="rounded-full bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-700 ring-1 ring-sky-500/20 ring-inset">Varsayılan</span>}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-slate-500">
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
              </div>
              <p className="text-xs text-slate-400">
                {hesap.kod}
                {hesap.hesapNo ? ` · Hesap no ${hesap.hesapNo}` : ''} · {hesap.paraBirimi} vadesiz
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-200/70 ring-inset sm:grid-cols-4 sm:gap-4 sm:p-4 lg:w-[38rem]">
            <Rakam label="Toplam giriş" value={<span className="text-emerald-700">{formatMoney(tumGiris)}</span>} />
            <Rakam label="Toplam çıkış" value={<span className="text-rose-700">{formatMoney(tumCikis)}</span>} />
            <Rakam label="Masraf / komisyon" value={formatMoney(tumMasraf)} />
            <Rakam label="Hesap bakiyesi" value={<BankaTutar kurus={bakiye} />} vurgulu />
          </div>
        </div>
      </section>

      {/* Yeni işlem */}
      <section aria-labelledby="banka-yeni-islem" className="mt-5 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
          <div className="min-w-0">
            <h2 id="banka-yeni-islem" className="text-sm font-semibold text-slate-900">
              Yeni işlem
            </h2>
            <p className="text-xs text-slate-500">Bu hesaba havale, kasa, virman, masraf veya açılış kaydı ekleyin</p>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <span className="hidden items-center gap-3 text-[11px] text-slate-500 md:flex">
              <span className="flex items-center gap-1.5">
                <YonIsareti yon="giris" /> Hesaba giriş
              </span>
              <span className="flex items-center gap-1.5">
                <YonIsareti yon="cikis" /> Hesaptan çıkış
              </span>
              <span className="flex items-center gap-1.5">
                <YonIsareti yon="transfer" /> Hesaplar arası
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
        <div className="grid gap-px bg-slate-100 sm:grid-cols-2 lg:grid-cols-3">
          {ISLEM_GRUPLARI.map((g) => (
            <div key={g.baslik} className="bg-white p-3 sm:p-4 sm:last:col-span-2">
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
                {g.islemler.map(([t, etiket, yon, ipucu]) => {
                  const k = ISLEM_KISAYOL[t];
                  return (
                    <li key={t} className={g.islemler.length === 1 ? 'col-span-2 sm:col-span-1' : ''}>
                      <button
                        type="button"
                        onClick={() => setAktif(t)}
                        title={`${etiket} · ${ipucu} (${kisayolMetni(k)})`}
                        aria-keyshortcuts={kisayolMetni(k)}
                        className="group flex h-9 w-full items-center gap-2.5 rounded-lg px-2 text-left text-sm text-slate-700 transition outline-none hover:bg-slate-50 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-brand-500/40"
                      >
                        <YonIsareti yon={yon} />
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

      {/* Banka hareketleri */}
      <section className="mt-5 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-4 py-3">
          <h2 className="text-sm font-semibold text-slate-900">
            Hesap hareketleri <span className="font-normal text-slate-400">({gorunen.length})</span>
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
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {devreden != null && (
                  <tr className="bg-sky-50/40">
                    <td className="py-2.5 pl-4 text-slate-500 tabular-nums">{formatTarih(baslangic)}</td>
                    <td className="px-3 py-2.5 font-medium text-slate-700" colSpan={4}>
                      Devreden bakiye
                    </td>
                    <td className="py-2.5 pr-4 text-right font-medium">
                      <BankaTutar kurus={devreden} />
                    </td>
                  </tr>
                )}
                {gorunen.map((h) => (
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
                    <BankaTutar kurus={aralikta[aralikta.length - 1]?.bakiye ?? devreden ?? 0} />
                  </td>
                </tr>
              </tfoot>
            </table>

            <ul className="divide-y divide-slate-100 md:hidden">
              {devreden != null && (
                <li className="flex justify-between bg-sky-50/40 px-4 py-2.5 text-sm">
                  <span className="font-medium text-slate-700">Devreden bakiye</span>
                  <BankaTutar kurus={devreden} className="font-semibold" />
                </li>
              )}
              {gorunen.map((h) => (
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
                    <p className="text-[11px] text-slate-500">
                      Bakiye <BankaTutar kurus={h.bakiye} />
                    </p>
                  </div>
                </li>
              ))}
            </ul>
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
      <Modal open={yardim} onClose={() => setYardim(false)} title="Klavye kısayolları" subtitle="Banka sayfasında, bir pencere açık değilken çalışır" size="lg">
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
              ['Yeni hesap', <Kbd key="y" kisayol={YENI_HESAP_KISAYOL} />],
              ['Hareketlerde ara', <Kbd key="a" kisayol={ARA_KISAYOL} />],
              ...(hesaplar.length > 1
                ? ([[`Hesap seç (1–${Math.min(hesaplar.length, 9)})`, <Kbd key="s">1…{Math.min(hesaplar.length, 9)}</Kbd>]] as [string, ReactNode][])
                : []),
              ['Bu listeyi aç', <Kbd key="?" kisayol={YARDIM_KISAYOL} />],
              ['Açık pencereyi kapat', <Kbd key="esc">Esc</Kbd>],
            ]}
          />
          <p className="text-xs text-slate-500 sm:col-span-2">
            Kural: harf işlemin baş harfidir, <b>Shift</b> ile aynı harf ters yönü açar (gelen/giden havale, para yatırma/çekme). Türkçe harfler de
            çalışır (Ç = C, İ = I).
          </p>
        </div>
      </Modal>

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
