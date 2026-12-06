import { useYeniParam } from '@/lib/yeniParam';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { TarihInput } from '@/components/TarihInput';
import { Link } from 'react-router-dom';
import { KASA_ISLEM_ETIKET, KASA_ISLEM_YON, formatMoney, kasaYuruyenBakiye, type KasaHareket, type KasaIslemTuru } from '@muhasebe/shared';
import { PageHeader } from '@/components/PageHeader';
import { Button, formatTarih, inputClass } from '@/components/form';
import { AcilisFisiModal } from '@/components/AcilisFisiModal';
import { CashIcon, CheckIcon, PlusIcon, SearchIcon } from '@/components/icons';
import { BelgeIsareti, IslemMenusu, useSilme } from '@/components/silme/SilmeProvider';
import { IslemCubugu } from '@/components/IslemCubugu';
import { useCariStore } from '@/data/cariStore';
import { cariAdi, trLower } from '../cari/cariUi';
import { KasaFormModal } from './forms/KasaFormModal';
import { KasaIslemModal, type KasaIslem } from './forms/KasaIslemModal';
import { KasaIslemSimge, KasaTutar } from './kasaUi';

/** Kasa sayfasındaki işlem düğmeleri: kasa işlem formları + yalnızca bu kasayı etkileyen açılış fişi. */
type Islem = KasaIslem | 'acilis-fisi';
const islemYonu = (t: Islem) => (t === 'acilis-fisi' ? 'giris' : KASA_ISLEM_YON[t]);

/** İşlem çubuğu: [işlem, kısa ad, ipucu]; gruplar ayraçla ayrılır. */
const ISLEM_GRUPLARI: [Islem, string, string][][] = [
  [
    ['cari-tahsilat', 'Tahsilat', 'Cariden tahsilat · cari ekstresine de yansır'],
    ['cari-odeme', 'Ödeme', 'Cariye ödeme · cari ekstresine de yansır'],
  ],
  [
    ['bankadan-cekilen', 'Bankadan çek', 'Bankadan çekilen · kasaya giriş'],
    ['bankaya-yatirilan', 'Bankaya yatır', 'Bankaya yatırılan · kasadan çıkış'],
  ],
  [
    ['cek-tahsilat', 'Çek tahsilatı', 'Portföydeki çekten tahsilat'],
    ['cek-odeme', 'Çek ödemesi', 'Çekle ödeme'],
  ],
  [['acilis-fisi', 'Açılış fişi', 'Açılış bakiyesi · yalnızca bu kasaya yazılır, karşı hesap yok']],
];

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
  useYeniParam((d) => setAktif(d === 'odeme' ? 'cari-odeme' : 'cari-tahsilat'));
  const [yeniKasa, setYeniKasa] = useState(false);
  const [filtre, setFiltre] = useState<Filtre>('hepsi');
  const [baslangic, setBaslangic] = useState('');
  const [bitis, setBitis] = useState('');
  const [q, setQ] = useState('');
  const [bildirim, setBildirim] = useState<string | null>(null);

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

  if (!kasa) {
    return (
      <div className="mx-auto max-w-7xl">
        <PageHeader title="Kasa" actions={<Button onClick={() => setYeniKasa(true)}>Yeni kasa</Button>} />
        <p className="text-sm text-slate-500">Henüz kasa tanımlı değil.</p>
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
          <Button variant="secondary" onClick={() => setYeniKasa(true)}>
            <PlusIcon className="size-4" />
            Yeni kasa
          </Button>
        }
      />

      {/* Kasa seçimi (birden fazla kasa varsa) */}
      {kasalar.length > 1 && (
        <div role="tablist" aria-label="Kasalar" className="-mx-1 mb-4 flex gap-2 overflow-x-auto px-1 pb-1">
          {kasalar.map((k) => {
            const secili = k.id === kasa.id;
            return (
              <div key={k.id} role="presentation" className="relative shrink-0">
                <button
                  {...silme.hedef({ tur: 'kasa', id: k.id })}
                  type="button"
                  role="tab"
                  aria-selected={secili}
                  onClick={() => setKasaId(k.id)}
                  className={`flex items-center gap-3 rounded-2xl border py-2.5 pr-11 pl-4 text-left transition ${
                    secili ? 'border-brand-500 bg-white ring-4 ring-brand-500/10' : 'border-slate-200 bg-white/60 hover:bg-white'
                  }`}
                >
                  <span className={`grid size-8 place-items-center rounded-xl ${secili ? 'bg-brand-50 text-brand-700' : 'bg-slate-100 text-slate-500'}`}>
                    <CashIcon className="size-4" />
                  </span>
                  <span>
                    <span className="block text-sm font-medium text-slate-900">{k.ad}</span>
                    <span className="block text-xs text-slate-500 tabular-nums">{formatMoney(store.kasaBakiyesi(k.id))}</span>
                  </span>
                </button>
                <IslemMenusu hedef={{ tur: 'kasa', id: k.id }} className="absolute top-1/2 right-1.5 -translate-y-1/2" />
              </div>
            );
          })}
        </div>
      )}

      {/* Kasa özeti ve işlem çubuğu */}
      <section className="rounded-2xl border border-slate-200/80 bg-white px-4 py-4 shadow-sm sm:px-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
              <CashIcon className="size-5" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-lg font-semibold tracking-tight text-slate-900">{kasa.ad}</h2>
                {kasa.varsayilan && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">Varsayılan</span>}
              </div>
              <p className="font-mono text-xs text-slate-500">
                {kasa.kod} · {kasa.paraBirimi}
              </p>
            </div>
          </div>
          <dl className="grid grid-cols-3 gap-x-6 gap-y-2 lg:flex lg:items-end lg:gap-8">
            <Rakam label="Toplam giriş" value={<span className="text-emerald-700">{formatMoney(tumGiris)}</span>} />
            <Rakam label="Toplam çıkış" value={<span className="text-rose-700">{formatMoney(tumCikis)}</span>} />
            <Rakam label="Bugün" value={`${bugunSayisi} hareket`} />
            <Rakam label="Kasa bakiyesi" value={<KasaTutar kurus={bakiye} />} vurgulu className="col-span-3 border-t border-slate-100 pt-2 lg:col-span-1 lg:border-0 lg:pt-0" />
          </dl>
        </div>
        <IslemCubugu
          ariaLabel="Yeni kasa işlemi"
          gruplar={ISLEM_GRUPLARI.map((g) => ({
            ogeler: g.map(([t, etiket, title]) => ({ key: t, etiket, title, yon: t === 'acilis-fisi' ? undefined : islemYonu(t), onClick: () => setAktif(t) })),
          }))}
        />
      </section>

      {/* Kasa hareketleri */}
      <section className="mt-4 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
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
              <input type="search" className={`${inputClass} py-1.5 pl-9`} placeholder="Belge, açıklama, cari…" value={q} onChange={(e) => setQ(e.target.value)} />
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
                  <th className="py-2.5 pr-2 text-right font-medium">Bakiye</th>
                  <th className="w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {devreden != null && (
                  <tr className="bg-amber-50/40">
                    <td className="py-2.5 pl-4 text-slate-500 tabular-nums">{formatTarih(baslangic)}</td>
                    <td className="px-3 py-2.5 font-medium text-slate-700" colSpan={4}>
                      Devreden bakiye
                    </td>
                    <td className="py-2.5 pr-2 text-right font-medium">
                      <KasaTutar kurus={devreden} />
                    </td>
                    <td />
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
                    <td className="py-2.5 pr-2 text-right font-medium whitespace-nowrap">
                      <KasaTutar kurus={h.bakiye} />
                    </td>
                    <td className="px-2 text-right">
                      <IslemMenusu hedef={{ tur: 'islem', islemId: h.islemId }} />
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
                  <td className="py-3 pr-2 text-right">
                    <KasaTutar kurus={aralikta[aralikta.length - 1]?.bakiye ?? devreden ?? 0} />
                  </td>
                  <td />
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
                    <p className="text-xs text-slate-500">
                      Bakiye <KasaTutar kurus={h.bakiye} />
                    </p>
                  </div>
                  <IslemMenusu hedef={{ tur: 'islem', islemId: h.islemId }} className="-mr-2" />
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
        <div role="status" className="login-enter fixed bottom-20 left-1/2 lg:bottom-5 z-[60] flex -translate-x-1/2 items-center gap-2 rounded-full bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-xl">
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
      <dt className="truncate text-xs font-medium text-slate-500">{label}</dt>
      <dd className={`truncate font-semibold tabular-nums ${vurgulu ? 'text-2xl tracking-tight' : 'text-sm text-slate-900 sm:text-base'}`}>{value}</dd>
    </div>
  );
}

