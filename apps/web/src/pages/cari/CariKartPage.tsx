import { useCallback, useEffect, useMemo, useState, type ComponentType, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  CARI_ISLEM_ETIKET,
  CEK_DURUM_ETIKET,
  FATURA_TURLERI,
  cariBakiye,
  formatMoney,
  type CariIslemTuru,
  type FaturaTuru,
  VADE_DURUM_ETIKET,
  type VadeDurumu,
} from '@muhasebe/shared';
import { AcilisFisiModal } from '@/components/AcilisFisiModal';
import { Button, bugunISO, formatTarih } from '@/components/form';
import { Kbd } from '@/components/Kbd';
import { Modal } from '@/components/Modal';
import { ayniKisayol, kisayolMetni, useKisayollar, type Kisayol } from '@/lib/kisayol';
import { ArrowLeftIcon, BankIcon, ChequeIcon, CheckIcon, InvoiceIcon, MailIcon, MapPinIcon, PencilIcon, PhoneIcon, SwapIcon, CashIcon } from '@/components/icons';
import { BelgeIsareti, SilDugmesi, useSilme } from '@/components/silme/SilmeProvider';
import { useCariStore } from '@/data/cariStore';
import { BankaIslemModal } from '../banka/forms/BankaIslemModal';
import { NotFoundPage } from '../NotFoundPage';
import { Bakiye, CariAvatar, IslemSimge, TurBadge, cariAdi } from './cariUi';
import { CariFormModal } from './forms/CariFormModal';
import { CekCikisModal, CekGirisModal } from './forms/CekModal';
import { DekontModal } from './forms/DekontModal';
import { FaturaModal } from './forms/FaturaModal';
import { TahsilatOdemeModal } from './forms/TahsilatOdemeModal';

type Havale = 'gelen-havale' | 'giden-havale';
/**
 * Cari işlem türleri + banka modülüyle ortak gelen/giden havale (ekstreye tahsilat/ödeme fişi olarak yazılır).
 * `devir` = açılış fişi: yalnızca bu kartın açılış bakiyesi, karşı hesabı yoktur.
 */
type Islem = CariIslemTuru | Havale;
const HAVALE_ETIKET: Record<Havale, string> = { 'gelen-havale': 'Gelen havale', 'giden-havale': 'Giden havale' };
const islemEtiketi = (t: Islem) => (t === 'gelen-havale' || t === 'giden-havale' ? HAVALE_ETIKET[t] : (KISA_ETIKET[t] ?? CARI_ISLEM_ETIKET[t]));

interface IslemGrubu {
  baslik: string;
  aciklama: string;
  icon: ComponentType<{ className?: string }>;
  tone: string;
  /** Grubun satırlarındaki renk noktası. */
  nokta: string;
  /** Tam satır kaplar (Faturalar: alt satırda, işlemleri yan yana). */
  genis?: boolean;
  islemler: Islem[];
}

const ISLEM_GRUPLARI: IslemGrubu[] = [
  { baslik: 'Fişler', aciklama: 'Kasa / banka', icon: CashIcon, tone: 'from-emerald-400 to-teal-500', nokta: 'bg-emerald-500', islemler: ['tahsilat', 'odeme'] },
  { baslik: 'Havale / EFT', aciklama: 'Banka hesabı üzerinden', icon: BankIcon, tone: 'from-sky-400 to-cyan-500', nokta: 'bg-sky-500', islemler: ['gelen-havale', 'giden-havale'] },
  { baslik: 'Dekontlar', aciklama: 'Virman ve açılış fişi', icon: SwapIcon, tone: 'from-indigo-500 to-violet-500', nokta: 'bg-violet-500', islemler: ['borc-dekontu', 'alacak-dekontu', 'devir'] },
  { baslik: 'Çekler', aciklama: 'Portföy giriş / çıkış', icon: ChequeIcon, tone: 'from-fuchsia-500 to-pink-500', nokta: 'bg-fuchsia-500', islemler: ['cek-giris', 'cek-cikis'] },
  { baslik: 'Faturalar', aciklama: 'Satış, alış, iade, perakende, müstahsil', icon: InvoiceIcon, tone: 'from-brand-500 to-sky-500', nokta: 'bg-brand-500', genis: true, islemler: [...FATURA_TURLERI] },
];

/**
 * İşlem kısayolları. Kural: harf işlemin baş harfi; Shift aynı harfle ters yönü açar
 * (tahsilat/ödeme, gelen/giden, satış/alış, giriş/çıkış).
 */
const ISLEM_KISAYOL: Record<Islem, Kisayol> = {
  tahsilat: { tus: 't' },
  odeme: { tus: 't', shift: true },
  'gelen-havale': { tus: 'g' },
  'giden-havale': { tus: 'g', shift: true },
  'borc-dekontu': { tus: 'b' },
  'alacak-dekontu': { tus: 'a' },
  devir: { tus: 'd' },
  'satis-faturasi': { tus: 'f' },
  'alis-faturasi': { tus: 'f', shift: true },
  'satis-iade-faturasi': { tus: 'i' },
  'alis-iade-faturasi': { tus: 'i', shift: true },
  'perakende-satis-faturasi': { tus: 'p' },
  'perakende-satis-iade-faturasi': { tus: 'p', shift: true },
  'mustahsil-makbuzu': { tus: 'm' },
  'cek-giris': { tus: 'c' },
  'cek-cikis': { tus: 'c', shift: true },
};

/** İşlem dışı sayfa kısayolları (yardım penceresinde de listelenir). */
const KART_DUZENLE_KISAYOL: Kisayol = { tus: 'e' };
const YARDIM_KISAYOL: Kisayol = { tus: '?' };

const KISA_ETIKET: Partial<Record<CariIslemTuru, string>> = {
  devir: 'Açılış fişi',
  'cek-giris': 'Çek girişi',
  'cek-cikis': 'Çek çıkışı',
  'satis-iade-faturasi': 'Satış iade',
  'alis-iade-faturasi': 'Alış iade',
  'perakende-satis-faturasi': 'Perakende satış',
  'perakende-satis-iade-faturasi': 'Perakende iade',
};

type Filtre = 'hepsi' | 'fis' | 'dekont' | 'fatura' | 'cek';
const FILTRE_TURLERI: Record<Exclude<Filtre, 'hepsi'>, CariIslemTuru[]> = {
  fis: ['tahsilat', 'odeme'],
  dekont: ['borc-dekontu', 'alacak-dekontu', 'devir'],
  fatura: FATURA_TURLERI,
  cek: ['cek-giris', 'cek-cikis'],
};

export function CariKartPage() {
  const { id = '' } = useParams();
  const store = useCariStore();
  const silme = useSilme();
  const navigate = useNavigate();
  const cari = store.cariById(id);
  const [aktif, setAktif] = useState<Islem | null>(null);
  const [duzenle, setDuzenle] = useState(false);
  const [sekme, setSekme] = useState<'hareket' | 'cek' | 'bilgi'>('hareket');
  const [filtre, setFiltre] = useState<Filtre>('hepsi');
  const [bildirim, setBildirim] = useState<string | null>(null);
  const [yardim, setYardim] = useState(false);

  useEffect(() => {
    if (!bildirim) return;
    const t = setTimeout(() => setBildirim(null), 3500);
    return () => clearTimeout(t);
  }, [bildirim]);

  const hareketler = useMemo(() => {
    const list = store.hareketlerOf(id).sort((a, b) => a.tarih.localeCompare(b.tarih));
    let bakiye = 0;
    return list.map((h) => {
      bakiye += h.borc - h.alacak;
      return { ...h, bakiye };
    });
  }, [store, id]);

  const ozet = cariBakiye(hareketler);
  const stokHareketSayisi = store.stokHareketleri.filter((h) => h.cariId === id).length;
  const cekler = store.cekler.filter((c) => c.alinanCariId === id || c.verilenCariId === id);
  const gorunen = (filtre === 'hepsi' ? hareketler : hareketler.filter((h) => FILTRE_TURLERI[filtre].includes(h.islemTuru))).slice().reverse();

  const kapat = useCallback(() => setAktif(null), []);
  const kaydedildi = useCallback((m: string) => {
    setAktif(null);
    setSekme('hareket');
    setFiltre('hepsi');
    setBildirim(m);
  }, []);

  useKisayollar(
    (k) => {
      if (ayniKisayol(k, YARDIM_KISAYOL)) return () => setYardim(true);
      if (ayniKisayol(k, KART_DUZENLE_KISAYOL)) return () => setDuzenle(true);
      const islem = (Object.keys(ISLEM_KISAYOL) as Islem[]).find((t) => ayniKisayol(k, ISLEM_KISAYOL[t]));
      return islem ? () => setAktif(islem) : undefined;
    },
    !!cari && !aktif && !duzenle && !yardim,
  );

  if (!cari) return <NotFoundPage />;

  const formProps = { cari, onClose: kapat, onSaved: kaydedildi };

  return (
    <div className="mx-auto max-w-7xl">
      <Link to="/cari" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-900">
        <ArrowLeftIcon className="size-4" />
        Cari listesi
      </Link>

      {/* Başlık kartı */}
      <section className="relative overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
        <div className="pointer-events-none absolute -top-24 -right-24 size-64 rounded-full bg-brand-500/10 blur-3xl" />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center">
          <div className="flex min-w-0 flex-1 items-start gap-4">
            <CariAvatar cari={cari} size="lg" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">{cariAdi(cari)}</h1>
                <TurBadge tur={cari.tur} />
              </div>
              <p className="mt-0.5 font-mono text-sm text-slate-500">{cari.kod}</p>
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-slate-600">
                {cari.telefon && (
                  <a href={`tel:${cari.telefon.replace(/\s/g, '')}`} className="inline-flex items-center gap-1.5 hover:text-brand-700">
                    <PhoneIcon className="size-4 text-slate-400" />
                    {cari.telefon}
                  </a>
                )}
                {cari.eposta && (
                  <a href={`mailto:${cari.eposta}`} className="inline-flex items-center gap-1.5 hover:text-brand-700">
                    <MailIcon className="size-4 text-slate-400" />
                    {cari.eposta}
                  </a>
                )}
                {cari.il && (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPinIcon className="size-4 text-slate-400" />
                    {[cari.ilce, cari.il].filter(Boolean).join(' / ')}
                  </span>
                )}
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-50 p-3 sm:grid-cols-3 ring-1 ring-slate-200/70 ring-inset sm:gap-4 sm:p-4 lg:w-[28rem]">
            <Rakam label="Toplam borç" value={formatMoney(ozet.borc)} />
            <Rakam label="Toplam alacak" value={formatMoney(ozet.alacak)} />
            <Rakam label="Bakiye" value={<Bakiye kurus={ozet.bakiye} />} vurgulu className="col-span-2 border-t border-slate-200/70 pt-2 sm:col-span-1 sm:border-0 sm:pt-0" />
          </div>
          <div className="flex gap-2 self-start lg:flex-col lg:self-center">
            <Button variant="secondary" onClick={() => setDuzenle(true)}>
              <PencilIcon className="size-4" />
              Kartı düzenle
            </Button>
            <SilDugmesi hedef={{ tur: 'cari', id: cari.id }} etiket="Kartı sil" onSilindi={() => navigate('/cari')} />
          </div>
        </div>
      </section>

      <CariVadeOzeti cariId={cari.id} />

      {/* Yeni işlem */}
      <section aria-labelledby="yeni-islem-baslik" className="mt-5 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
          <div>
            <h2 id="yeni-islem-baslik" className="text-sm font-semibold text-slate-900">
              Yeni işlem
            </h2>
            <p className="text-xs text-slate-500">Bu cariye fiş, havale, dekont, fatura veya çek kaydı ekleyin</p>
          </div>
          <button
            type="button"
            onClick={() => setYardim(true)}
            className="hidden shrink-0 items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 ring-1 ring-slate-200 transition ring-inset hover:bg-slate-50 hover:text-slate-800 pointer-fine:inline-flex"
          >
            Klavye kısayolları
            <Kbd kisayol={YARDIM_KISAYOL} />
          </button>
        </div>
        <div className="grid gap-px bg-slate-100 sm:grid-cols-2 lg:grid-cols-4">
          {ISLEM_GRUPLARI.map((g) => (
            <div key={g.baslik} className={`bg-white p-3 sm:p-4 ${g.genis ? 'sm:col-span-2 lg:col-span-4' : ''}`}>
              <div className="mb-2.5 flex items-center gap-2.5 px-1">
                <span className={`grid size-8 shrink-0 place-items-center rounded-lg bg-gradient-to-br text-white shadow-sm ${g.tone}`}>
                  <g.icon className="size-4" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-sm leading-tight font-semibold text-slate-900">{g.baslik}</h3>
                  <p className="truncate text-xs text-slate-500">{g.aciklama}</p>
                </div>
              </div>
              <ul className={`grid grid-cols-2 gap-x-2 gap-y-0.5 ${g.genis ? 'lg:grid-cols-4' : 'sm:grid-cols-1'}`}>
                {g.islemler.map((t) => {
                  const k = ISLEM_KISAYOL[t];
                  return (
                    <li key={t}>
                      <button
                        type="button"
                        onClick={() => setAktif(t)}
                        title={`${islemEtiketi(t)} (${kisayolMetni(k)})`}
                        aria-keyshortcuts={kisayolMetni(k)}
                        className="group flex h-9 w-full items-center gap-2.5 rounded-lg px-2 text-left text-sm text-slate-700 transition outline-none hover:bg-slate-50 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-brand-500/40"
                      >
                        <span aria-hidden className={`size-1.5 shrink-0 rounded-full ${g.nokta} opacity-70 group-hover:opacity-100`} />
                        <span className="min-w-0 flex-1 truncate">{islemEtiketi(t)}</span>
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

      {/* Sekmeler */}
      <section className="mt-5 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <div className="flex gap-1 border-b border-slate-100 px-3 pt-2" role="tablist">
          {(
            [
              ['hareket', `Hareketler (${hareketler.length})`],
              ['cek', `Çekler (${cekler.length})`],
              ['bilgi', 'Kart bilgileri'],
            ] as const
          ).map(([k, l]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={sekme === k}
              onClick={() => setSekme(k)}
              className={`-mb-px border-b-2 px-3 py-2.5 text-sm font-medium transition ${
                sekme === k ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              {l}
            </button>
          ))}
          {stokHareketSayisi > 0 && (
            <Link
              to={`/stok?sekme=hareketler&cari=${cari.id}`}
              className="-mb-px ml-auto hidden items-center gap-1 self-center px-2 py-2 text-sm font-medium text-brand-600 hover:underline sm:inline-flex"
            >
              Stok hareketleri ({stokHareketSayisi}) →
            </Link>
          )}
        </div>

        {sekme === 'hareket' && (
          <>
            <div className="flex gap-1.5 overflow-x-auto px-4 py-3">
              {(
                [
                  ['hepsi', 'Tümü'],
                  ['fis', 'Tahsilat / ödeme'],
                  ['dekont', 'Dekontlar'],
                  ['fatura', 'Faturalar'],
                  ['cek', 'Çekler'],
                ] as const
              ).map(([k, l]) => (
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
            {gorunen.length === 0 ? (
              <p className="px-4 pb-10 pt-6 text-center text-sm text-slate-500">Bu kartta henüz hareket yok. Yukarıdan bir işlem başlatın.</p>
            ) : (
              <>
                <table className="hidden w-full text-sm md:table">
                  <thead className="bg-slate-50/70 text-left text-xs text-slate-500">
                    <tr>
                      <th className="py-2.5 pl-4 font-medium">Tarih</th>
                      <th className="px-3 py-2.5 font-medium">İşlem</th>
                      <th className="px-3 py-2.5 font-medium">Açıklama</th>
                      <th className="hidden px-3 py-2.5 font-medium lg:table-cell">Vade</th>
                      <th className="px-3 py-2.5 text-right font-medium">Borç</th>
                      <th className="px-3 py-2.5 text-right font-medium">Alacak</th>
                      <th className="py-2.5 pr-4 text-right font-medium">Bakiye</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {gorunen.map((h) => {
                      const karsi = store.cariById(h.karsiCariId);
                      return (
                        <tr key={h.id} {...silme.hedef({ tur: 'islem', islemId: h.islemId })} className="hover:bg-slate-50/60">
                          <td className="py-2.5 pl-4 whitespace-nowrap text-slate-600 tabular-nums">{formatTarih(h.tarih)}</td>
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-2.5">
                              <IslemSimge tur={h.islemTuru} className="size-8" />
                              <div>
                                <p className="font-medium whitespace-nowrap text-slate-900">{CARI_ISLEM_ETIKET[h.islemTuru]}</p>
                                <BelgeNo islemId={h.islemId} belgeNo={h.belgeNo} />
                              </div>
                            </div>
                          </td>
                          <td className="max-w-xs px-3 py-2.5 text-slate-600">
                            <p className="truncate">{h.aciklama}</p>
                            {karsi && (
                              <Link to={`/cari/${karsi.id}`} className="text-xs font-medium text-brand-600 hover:underline">
                                Karşı kart: {cariAdi(karsi)}
                              </Link>
                            )}
                          </td>
                          <td className="hidden px-3 py-2.5 whitespace-nowrap text-slate-500 tabular-nums lg:table-cell">{formatTarih(h.vadeTarihi) || '—'}</td>
                          <td className="px-3 py-2.5 text-right whitespace-nowrap text-slate-900 tabular-nums">{h.borc ? formatMoney(h.borc) : ''}</td>
                          <td className="px-3 py-2.5 text-right whitespace-nowrap text-slate-900 tabular-nums">{h.alacak ? formatMoney(h.alacak) : ''}</td>
                          <td className="py-2.5 pr-4 text-right font-medium whitespace-nowrap">
                            <Bakiye kurus={h.bakiye} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="border-t border-slate-200 bg-slate-50/70 text-sm font-semibold text-slate-900">
                    <tr>
                      <td className="py-3 pl-4" colSpan={3}>
                        Genel toplam
                      </td>
                      <td className="hidden lg:table-cell" />
                      <td className="px-3 py-3 text-right tabular-nums">{formatMoney(ozet.borc)}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{formatMoney(ozet.alacak)}</td>
                      <td className="py-3 pr-4 text-right">
                        <Bakiye kurus={ozet.bakiye} />
                      </td>
                    </tr>
                  </tfoot>
                </table>

                <ul className="divide-y divide-slate-100 md:hidden">
                  {gorunen.map((h) => {
                    const karsi = store.cariById(h.karsiCariId);
                    return (
                      <li key={h.id} {...silme.hedef({ tur: 'islem', islemId: h.islemId })} className="flex items-start gap-3 px-4 py-3">
                        <IslemSimge tur={h.islemTuru} className="size-9" />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-slate-900">{CARI_ISLEM_ETIKET[h.islemTuru]}</p>
                          <p className="truncate text-xs text-slate-500">
                            {formatTarih(h.tarih)} · <span className="font-mono">{h.belgeNo}</span>
                            <BelgeIsareti islemId={h.islemId} className="ml-1" />
                          </p>
                          {karsi && <p className="truncate text-xs text-brand-600">Karşı kart: {cariAdi(karsi)}</p>}
                        </div>
                        <div className="text-right">
                          <p className={`text-sm font-semibold tabular-nums ${h.borc ? 'text-slate-900' : 'text-rose-700'}`}>
                            {h.borc ? formatMoney(h.borc) : `− ${formatMoney(h.alacak)}`}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {h.borc ? 'Borç' : 'Alacak'} · <Bakiye kurus={h.bakiye} />
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </>
        )}

        {sekme === 'cek' &&
          (cekler.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-slate-500">Bu karta bağlı çek yok.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {cekler.map((c) => {
                const giris = c.alinanCariId === id;
                return (
                  <li key={c.id} {...silme.hedef({ tur: 'cek', id: c.id, cikis: !giris })} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <IslemSimge tur={giris ? 'cek-giris' : 'cek-cikis'} className="size-9" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-900">
                        {c.banka} · <span className="font-mono">No {c.cekNo}</span>
                        <BelgeIsareti islemId={store.hedefIslemId({ tur: 'cek', id: c.id, cikis: !giris })} className="ml-1" />
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {giris ? 'Alınan çek' : c.kendiCekimiz ? 'Verilen (kendi çekimiz)' : 'Ciro edilen çek'} · Keşideci: {c.kesideci} · Vade {formatTarih(c.vadeTarihi)}
                      </p>
                    </div>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">{CEK_DURUM_ETIKET[c.durum]}</span>
                    <span className="w-32 text-right text-sm font-semibold text-slate-900 tabular-nums">{formatMoney(c.tutar)}</span>
                  </li>
                );
              })}
            </ul>
          ))}

        {sekme === 'bilgi' && (
          <dl className="grid gap-x-8 gap-y-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
            <Bilgi l="Cari kodu" v={<span className="font-mono">{cari.kod}</span>} />
            <Bilgi l="Kod türü" v={<TurBadge tur={cari.tur} />} />
            <Bilgi l={cari.soyad ? 'Ad / Soyad' : 'Ünvan'} v={cariAdi(cari)} />
            <Bilgi l={cari.soyad ? 'TC kimlik no' : 'Vergi no'} v={cari.vergiNo} />
            <Bilgi l="Vergi dairesi" v={cari.vergiDairesi} />
            <Bilgi l="Telefon" v={cari.telefon} />
            <Bilgi l="E-posta" v={cari.eposta} />
            <Bilgi l="İl / İlçe" v={[cari.il, cari.ilce].filter(Boolean).join(' / ')} />
            <Bilgi l="Adres" v={cari.adres} />
            <Bilgi l="Vade" v={cari.vadeGun != null ? `${cari.vadeGun} gün` : undefined} />
            <Bilgi l="Risk limiti" v={cari.riskLimiti != null ? formatMoney(cari.riskLimiti) : undefined} />
            <Bilgi l="Açılış tarihi" v={formatTarih(cari.olusturma)} />
          </dl>
        )}
      </section>

      {/* İşlem formları */}
      {(aktif === 'tahsilat' || aktif === 'odeme') && <TahsilatOdemeModal tur={aktif} {...formProps} />}
      {(aktif === 'borc-dekontu' || aktif === 'alacak-dekontu') && <DekontModal tur={aktif} {...formProps} />}
      {aktif && (FATURA_TURLERI as string[]).includes(aktif) && <FaturaModal tur={aktif as FaturaTuru} {...formProps} />}
      {aktif === 'devir' && (
        <AcilisFisiModal
          hesap={`${cariAdi(cari)} · ${cari.kod}`}
          mevcutBakiye={ozet.bakiye}
          bakiyeGoster={(k) => <Bakiye kurus={k} />}
          yonlu
          belgeNoUret={(t) => store.sonrakiAcilisBelgeNo('cari', t)}
          kaydet={(d) => {
            store.cariAcilisFisiKaydet({ cariId: cari.id, yon: d.yon, tarih: d.tarih, belgeNo: d.belgeNo, tutar: d.tutar, aciklama: d.aciklama });
            kaydedildi(`Açılış fişi kaydedildi · ${d.yon === 'borc' ? 'borç' : 'alacak'} ${formatMoney(d.tutar)}`);
          }}
          onClose={kapat}
        />
      )}
      {aktif === 'cek-giris' && <CekGirisModal {...formProps} />}
      {aktif === 'cek-cikis' && <CekCikisModal {...formProps} />}
      {(aktif === 'gelen-havale' || aktif === 'giden-havale') && <BankaIslemModal tur={aktif} cariId={cari.id} onClose={kapat} onSaved={kaydedildi} />}
      <Modal open={yardim} onClose={() => setYardim(false)} title="Klavye kısayolları" subtitle="Cari kartında, bir pencere açık değilken çalışır" size="lg">
        <div className="grid gap-4 text-sm sm:grid-cols-2">
          {ISLEM_GRUPLARI.map((g) => (
            <div key={g.baslik}>
              <p className="mb-1 text-xs font-semibold tracking-wide text-slate-400 uppercase">{g.baslik}</p>
              <ul className="divide-y divide-slate-100 rounded-xl ring-1 ring-slate-200">
                {g.islemler.map((t) => (
                  <li key={t} className="flex items-center justify-between gap-3 px-3 py-2">
                    <span className="text-slate-700">{islemEtiketi(t)}</span>
                    <Kbd kisayol={ISLEM_KISAYOL[t]} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <div>
            <p className="mb-1 text-xs font-semibold tracking-wide text-slate-400 uppercase">Genel</p>
            <ul className="divide-y divide-slate-100 rounded-xl ring-1 ring-slate-200">
              <li className="flex items-center justify-between gap-3 px-3 py-2">
                <span className="text-slate-700">Kartı düzenle</span>
                <Kbd kisayol={KART_DUZENLE_KISAYOL} />
              </li>
              <li className="flex items-center justify-between gap-3 px-3 py-2">
                <span className="text-slate-700">Bu listeyi aç</span>
                <Kbd kisayol={YARDIM_KISAYOL} />
              </li>
              <li className="flex items-center justify-between gap-3 px-3 py-2">
                <span className="text-slate-700">Açık pencereyi kapat</span>
                <Kbd>Esc</Kbd>
              </li>
            </ul>
          </div>
          <p className="text-xs text-slate-500 sm:col-span-2">
            Kural: harf işlemin baş harfidir, <b>Shift</b> ile aynı harf ters yönü açar (tahsilat/ödeme, gelen/giden, satış/alış, giriş/çıkış). Türkçe
            harfler de çalışır (Ç = C, İ = I).
          </p>
        </div>
      </Modal>
      <CariFormModal open={duzenle} onClose={() => setDuzenle(false)} cari={cari} onSaved={() => setBildirim('Kart bilgileri güncellendi')} />

      {/* Bildirim */}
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

function Rakam({ label, value, vurgulu, className = '' }: { label: string; value: ReactNode; vurgulu?: boolean; className?: string }) {
  return (
    <div className={`min-w-0 ${className}`}>
      <p className="truncate text-[11px] font-medium text-slate-500">{label}</p>
      <p className={`truncate font-semibold tabular-nums ${vurgulu ? 'text-base sm:text-lg' : 'text-sm text-slate-900 sm:text-base'}`}>{value}</p>
    </div>
  );
}

function Bilgi({ l, v }: { l: string; v: ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium text-slate-500">{l}</dt>
      <dd className="mt-0.5 text-sm text-slate-900">{v || <span className="text-slate-300">—</span>}</dd>
    </div>
  );
}

/** Faturadan doğan satırlarda belge no fatura detayına bağlantıdır. */
function BelgeNo({ islemId, belgeNo }: { islemId: string; belgeNo: string }) {
  const store = useCariStore();
  const f = store.faturaOfIslem(islemId);
  if (!f)
    return (
      <p className="font-mono text-xs text-slate-500">
        {belgeNo}
        <BelgeIsareti islemId={islemId} className="ml-1" />
      </p>
    );
  return (
    <p className="text-xs">
      <Link to={`/faturalar/${f.id}`} className="font-mono text-brand-600 hover:underline">
        {belgeNo}
      </Link>
      <BelgeIsareti islemId={islemId} className="ml-1" />
    </p>
  );
}

/** Cari kartında vade takibi özeti (ödenmemiş vadeli / açık hesap faturalar); Vade takibi listesine bağlar. */
function CariVadeOzeti({ cariId }: { cariId: string }) {
  const store = useCariStore();
  const list = useMemo(() => store.faturaTakip(bugunISO()).filter((t) => t.fatura.cariId === cariId), [store, cariId]);
  if (!list.length) return null;
  const parca = (durum: VadeDurumu, liste: string, renk: string) => {
    const l = list.filter((t) => t.durum === durum);
    if (!l.length) return null;
    const tahsil = l.filter((t) => t.yon === 'tahsil').reduce((a, t) => a + t.kalan, 0);
    const odeme = l.filter((t) => t.yon === 'odeme').reduce((a, t) => a + t.kalan, 0);
    return (
      <Link
        to={`/cari/vade-takibi?liste=${liste}${tahsil || !odeme ? '' : '&yon=odeme'}&cari=${cariId}`}
        className="flex min-w-0 flex-1 items-center gap-2 rounded-xl px-3 py-2 text-sm hover:bg-slate-50"
      >
        <span className={`size-2 shrink-0 rounded-full ${renk}`} />
        <span className="font-medium text-slate-700">{VADE_DURUM_ETIKET[durum]}</span>
        <span className="text-xs text-slate-400">({l.length})</span>
        <span className="ml-auto text-right text-xs tabular-nums">
          {tahsil > 0 && <span className="block font-semibold text-emerald-700">{formatMoney(tahsil)} tahsil</span>}
          {odeme > 0 && <span className="block font-semibold text-rose-700">{formatMoney(odeme)} ödenecek</span>}
        </span>
      </Link>
    );
  };
  return (
    <section aria-label="Vade takibi" className="mt-5 flex flex-col gap-1 rounded-2xl border border-slate-200/80 bg-white p-2 shadow-sm sm:flex-row">
      {parca('vadesi-gelen', 'gelen', 'bg-rose-500')}
      {parca('vadesi-gelmeyen', 'gelmeyen', 'bg-amber-500')}
      {parca('acik-hesap', 'acik', 'bg-brand-500')}
    </section>
  );
}
