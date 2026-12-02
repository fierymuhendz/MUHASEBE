import { useMemo, useState } from 'react';
import {
  CARI_ISLEM_ETIKET,
  CARI_ISLEM_YON,
  FATURA_TURLERI,
  KDV_ORANLARI,
  FATURA_STOK_HAREKET,
  STOK_HAREKET_YON,
  faturaHesapla,
  faturaListeFiyati,
  formatMiktar,
  faturaSatirHesapla,
  formatMoney,
  type FaturaSatiri,
  type FaturaTuru,
  type StokKart,
} from '@muhasebe/shared';
import { Modal } from '@/components/Modal';
import { MoneyInput } from '@/components/MoneyInput';
import { Button, Field, bugunISO, gunEkle, inputClass } from '@/components/form';
import { BoxIcon, CloseIcon, PlusIcon, TrashIcon } from '@/components/icons';
import { BIRIMLER } from '@/data/cariData';
import { useCariStore } from '@/data/cariStore';
import { IslemSimge, cariAdi } from '../cariUi';
import { BakiyeEtkisi, type IslemFormProps } from './ortak';

interface SatirForm {
  key: number;
  /** Seçilen stok kartı; kayıtta stok hareketi oluşturur. */
  stokId?: string;
  aciklama: string;
  miktar: string;
  birim: string;
  birimFiyat: number | null;
  iskonto: string;
  kdvOrani: number;
}

let satirKey = 0;
const bosSatir = (kdv = 20): SatirForm => ({ key: satirKey++, aciklama: '', miktar: '1', birim: 'Adet', birimFiyat: null, iskonto: '', kdvOrani: kdv });

/** "2,5" → 2.5; geçersizse 0. */
const sayi = (s: string) => {
  const n = Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

const STOPAJ_ORANLARI = [
  { v: 2, l: '%2 · Bitkisel ürün' },
  { v: 1, l: '%1 · Hayvan / hayvansal ürün' },
  { v: 0, l: '%0 · Stopaj yok' },
];

const IADE = (t: FaturaTuru) => t === 'satis-iade-faturasi' || t === 'alis-iade-faturasi';

/** Stok seçim listesindeki görünen metin. */
const stokEtiket = (s: StokKart) => `${s.kod} · ${s.ad}`;

export function FaturaModal({ tur: ilkTur, cari, onClose, onSaved }: IslemFormProps & { tur: FaturaTuru }) {
  const store = useCariStore();
  const [tur, setTur] = useState<FaturaTuru>(ilkTur);
  const mustahsil = tur === 'mustahsil-makbuzu';
  const [tarih, setTarih] = useState(bugunISO());
  const [vadeTarihi, setVadeTarihi] = useState(gunEkle(bugunISO(), cari.vadeGun ?? 0));
  const [belgeNo, setBelgeNo] = useState(() => store.sonrakiBelgeNo(ilkTur));
  const [belgeNoElle, setBelgeNoElle] = useState(false);
  const [iadeFaturaNo, setIadeFaturaNo] = useState('');
  const [aciklama, setAciklama] = useState('');
  const [satirlar, setSatirlar] = useState<SatirForm[]>(() => [bosSatir(mustahsil ? 0 : 20)]);
  const [stopajOrani, setStopajOrani] = useState(2);
  const [sgkOrani, setSgkOrani] = useState('1');
  const [denendi, setDenendi] = useState(false);

  const girisSatirlari: FaturaSatiri[] = useMemo(
    () =>
      satirlar.map((s) => ({
        stokId: s.stokId,
        aciklama: s.aciklama.trim(),
        miktar: sayi(s.miktar),
        birim: s.birim,
        birimFiyat: s.birimFiyat ?? 0,
        iskontoOrani: Math.min(100, sayi(s.iskonto)),
        kdvOrani: mustahsil ? 0 : s.kdvOrani,
      })),
    [satirlar, mustahsil],
  );
  const toplam = faturaHesapla({ tur, satirlar: girisSatirlari, stopajOrani, sgkKesintiOrani: sayi(sgkOrani) });

  const kdvDagilim = useMemo(() => {
    const m = new Map<number, number>();
    for (const s of girisSatirlari) {
      const t = faturaSatirHesapla(s);
      if (t.kdv) m.set(s.kdvOrani, (m.get(s.kdvOrani) ?? 0) + t.kdv);
    }
    return [...m.entries()].sort((a, b) => a[0] - b[0]);
  }, [girisSatirlari]);

  const gecerliSatirlar = girisSatirlari.filter((s) => s.aciklama && s.miktar > 0 && s.birimFiyat > 0);
  const hata =
    !belgeNo.trim()
      ? 'Belge no zorunlu.'
      : gecerliSatirlar.length === 0
        ? 'En az bir satırda açıklama, miktar ve birim fiyat girin.'
        : gecerliSatirlar.length !== girisSatirlari.length
          ? 'Eksik satırları tamamlayın veya silin.'
          : toplam.cariTutar <= 0
            ? 'Toplam sıfırdan büyük olmalı.'
            : '';

  function turDegistir(t: FaturaTuru) {
    setTur(t);
    if (!belgeNoElle) setBelgeNo(store.sonrakiBelgeNo(t));
    if (t === 'mustahsil-makbuzu') setSatirlar((ss) => ss.map((s) => ({ ...s, kdvOrani: 0 })));
    else if (tur === 'mustahsil-makbuzu') setSatirlar((ss) => ss.map((s) => ({ ...s, kdvOrani: 20 })));
  }

  const guncelle = (key: number, p: Partial<SatirForm>) => setSatirlar((ss) => ss.map((s) => (s.key === key ? { ...s, ...p } : s)));

  const aktifStoklar = useMemo(() => store.stoklar.filter((x) => x.aktif), [store.stoklar]);
  const stokCikisi = STOK_HAREKET_YON[FATURA_STOK_HAREKET[tur]] === 'cikis';
  const stokluSatir = satirlar.filter((s) => {
    const st = store.stokById(s.stokId);
    return st && st.tur !== 'hizmet';
  }).length;

  /** Açıklama alanına stok kodu ya da listeden "KOD · Ad" girilirse satır o stoka bağlanır ve kart bilgileri dolar. */
  function aciklamaDegisti(key: number, v: string) {
    const ust = v.trim().toLocaleUpperCase('tr-TR');
    const st = aktifStoklar.find((x) => stokEtiket(x) === v || x.kod === ust || (x.barkod && x.barkod === v.trim()));
    if (!st) return guncelle(key, { aciklama: v });
    guncelle(key, { stokId: st.id, aciklama: st.ad, birim: st.birim, birimFiyat: faturaListeFiyati(tur, st) || null, kdvOrani: mustahsil ? 0 : st.kdvOrani });
  }

  function kaydet() {
    setDenendi(true);
    if (hata) return;
    store.faturaKaydet({
      tur,
      cariId: cari.id,
      tarih,
      vadeTarihi: IADE(tur) ? undefined : vadeTarihi,
      belgeNo: belgeNo.trim(),
      iadeFaturaNo: IADE(tur) ? iadeFaturaNo.trim() || undefined : undefined,
      satirlar: girisSatirlari,
      stopajOrani: mustahsil ? stopajOrani : undefined,
      sgkKesintiOrani: mustahsil ? sayi(sgkOrani) : undefined,
      aciklama: aciklama.trim(),
    });
    onSaved(`${CARI_ISLEM_ETIKET[tur]} kaydedildi · ${formatMoney(toplam.cariTutar)}`);
  }

  const yon = CARI_ISLEM_YON[tur];

  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      title={CARI_ISLEM_ETIKET[tur]}
      subtitle={`${cariAdi(cari)} · ${cari.kod}`}
      icon={<IslemSimge tur={tur} className="size-10" />}
      footer={
        <>
          {denendi && hata && <p className="mr-auto text-xs text-rose-600">{hata}</p>}
          <Button variant="secondary" onClick={onClose}>
            Vazgeç
          </Button>
          <Button onClick={kaydet}>Kaydet · {formatMoney(toplam.cariTutar)}</Button>
        </>
      }
    >
      <div className="space-y-5">
        {/* Tür seçimi */}
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" role="radiogroup" aria-label="Fatura türü">
          {FATURA_TURLERI.map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={tur === t}
              onClick={() => turDegistir(t)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition ${
                tur === t ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {CARI_ISLEM_ETIKET[t]}
            </button>
          ))}
        </div>

        {/* Başlık alanları */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Field label={mustahsil ? 'Makbuz no' : 'Fatura no'} required>
            {(id) => (
              <input
                id={id}
                className={`${inputClass} font-mono`}
                value={belgeNo}
                onChange={(e) => {
                  setBelgeNo(e.target.value);
                  setBelgeNoElle(true);
                }}
              />
            )}
          </Field>
          <Field label="Tarih" required>
            {(id) => (
              <input
                id={id}
                type="date"
                className={inputClass}
                value={tarih}
                onChange={(e) => {
                  setTarih(e.target.value);
                  if (e.target.value) setVadeTarihi(gunEkle(e.target.value, cari.vadeGun ?? 0));
                }}
              />
            )}
          </Field>
          {IADE(tur) ? (
            <Field label="İade edilen fatura no" className="col-span-2">
              {(id) => <input id={id} className={`${inputClass} font-mono`} value={iadeFaturaNo} onChange={(e) => setIadeFaturaNo(e.target.value)} placeholder="Örn. SF-2026-0466" />}
            </Field>
          ) : (
            <Field label="Vade tarihi" hint={cari.vadeGun ? `Kart vadesi: ${cari.vadeGun} gün` : undefined}>
              {(id) => <input id={id} type="date" className={inputClass} value={vadeTarihi} onChange={(e) => setVadeTarihi(e.target.value)} />}
            </Field>
          )}
          {!IADE(tur) && (
            <Field label="Açıklama">
              {(id) => <input id={id} className={inputClass} value={aciklama} onChange={(e) => setAciklama(e.target.value)} />}
            </Field>
          )}
        </div>

        {/* Satırlar */}
        <div className="rounded-2xl ring-1 ring-slate-200">
          <div
            className={`hidden gap-2 border-b border-slate-100 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-500 lg:grid ${
              mustahsil ? 'lg:grid-cols-[1fr_5rem_6rem_8rem_4.5rem_8rem_2rem]' : 'lg:grid-cols-[1fr_5rem_6rem_8rem_4.5rem_5.5rem_8rem_2rem]'
            }`}
          >
            <span>{mustahsil ? 'Ürün' : 'Ürün / hizmet'}</span>
            <span>Miktar</span>
            <span>Birim</span>
            <span className="text-right">Birim fiyat</span>
            <span>İsk. %</span>
            {!mustahsil && <span>KDV</span>}
            <span className="text-right">Tutar</span>
            <span />
          </div>
          <ul className="divide-y divide-slate-100">
            {satirlar.map((s, i) => {
              const t = faturaSatirHesapla(girisSatirlari[i]!);
              return (
                <li
                  key={s.key}
                  className={`grid grid-cols-6 items-center gap-2 p-3 ${
                    mustahsil ? 'lg:grid-cols-[1fr_5rem_6rem_8rem_4.5rem_8rem_2rem]' : 'lg:grid-cols-[1fr_5rem_6rem_8rem_4.5rem_5.5rem_8rem_2rem]'
                  }`}
                >
                  <input
                    aria-label={`${i + 1}. satır açıklama veya stok`}
                    list="fatura-stoklari"
                    className={`${inputClass} col-span-5 lg:col-span-1 ${s.stokId ? 'border-brand-300 bg-brand-50/40' : ''}`}
                    placeholder="Stok kodu / adı yazın veya serbest açıklama"
                    value={s.aciklama}
                    onChange={(e) => aciklamaDegisti(s.key, e.target.value)}
                  />
                  <button
                    type="button"
                    aria-label={`${i + 1}. satırı sil`}
                    disabled={satirlar.length === 1}
                    onClick={() => setSatirlar((ss) => ss.filter((x) => x.key !== s.key))}
                    className="col-start-6 grid size-9 place-items-center justify-self-end rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30 lg:order-last lg:col-start-auto lg:size-8"
                  >
                    <TrashIcon className="size-4" />
                  </button>
                  <input
                    aria-label={`${i + 1}. satır miktar`}
                    inputMode="decimal"
                    className={`${inputClass} col-span-2 text-right tabular-nums lg:col-span-1`}
                    value={s.miktar}
                    onChange={(e) => guncelle(s.key, { miktar: e.target.value.replace(/[^\d.,]/g, '') })}
                  />
                  <select aria-label={`${i + 1}. satır birim`} className={`${inputClass} col-span-2 lg:col-span-1`} value={s.birim} onChange={(e) => guncelle(s.key, { birim: e.target.value })}>
                    {BIRIMLER.map((b) => (
                      <option key={b}>{b}</option>
                    ))}
                  </select>
                  <div className="col-span-2 lg:col-span-1">
                    <MoneyInput aria-label={`${i + 1}. satır birim fiyat`} value={s.birimFiyat} onChange={(v) => guncelle(s.key, { birimFiyat: v })} />
                  </div>
                  <input
                    aria-label={`${i + 1}. satır iskonto yüzdesi`}
                    inputMode="decimal"
                    placeholder="İsk. %"
                    className={`${inputClass} col-span-2 text-right tabular-nums lg:col-span-1`}
                    value={s.iskonto}
                    onChange={(e) => guncelle(s.key, { iskonto: e.target.value.replace(/[^\d.,]/g, '') })}
                  />
                  {!mustahsil && (
                    <select
                      aria-label={`${i + 1}. satır KDV oranı`}
                      className={`${inputClass} col-span-2 lg:col-span-1`}
                      value={s.kdvOrani}
                      onChange={(e) => guncelle(s.key, { kdvOrani: Number(e.target.value) })}
                    >
                      {KDV_ORANLARI.map((k) => (
                        <option key={k} value={k}>
                          %{k}
                        </option>
                      ))}
                    </select>
                  )}
                  <p className={`text-right text-sm font-semibold text-slate-900 tabular-nums ${mustahsil ? 'col-span-4' : 'col-span-2'} lg:col-span-1`}>
                    {formatMoney(t.net)}
                  </p>
                  <StokBilgisi stokId={s.stokId} miktar={girisSatirlari[i]!.miktar} cikis={stokCikisi} onKaldir={() => guncelle(s.key, { stokId: undefined })} />
                </li>
              );
            })}
          </ul>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 p-2">
            <Button variant="ghost" onClick={() => setSatirlar((ss) => [...ss, bosSatir(mustahsil ? 0 : 20)])}>
              <PlusIcon className="size-4" />
              Satır ekle
            </Button>
            <p className="px-2 text-xs text-slate-500">
              {stokluSatir > 0 ? (
                <>
                  <BoxIcon className="mr-1 inline size-3.5 align-[-2px] text-brand-600" />
                  {stokluSatir} satır stok {stokCikisi ? 'çıkışı' : 'girişi'} oluşturacak
                </>
              ) : (
                'Stok seçilmeyen satırlar stok hareketi oluşturmaz'
              )}
            </p>
          </div>
          <datalist id="fatura-stoklari">
            {aktifStoklar.map((x) => (
              <option key={x.id} value={stokEtiket(x)} />
            ))}
          </datalist>
        </div>

        {/* Toplamlar */}
        <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
          <div className="space-y-4">
            {mustahsil && (
              <div className="grid grid-cols-2 gap-3">
                <Field label="Gelir vergisi stopajı" hint="Oranları mali müşavirinize teyit ettirin.">
                  {(id) => (
                    <select id={id} className={inputClass} value={stopajOrani} onChange={(e) => setStopajOrani(Number(e.target.value))}>
                      {STOPAJ_ORANLARI.map((o) => (
                        <option key={o.v} value={o.v}>
                          {o.l}
                        </option>
                      ))}
                    </select>
                  )}
                </Field>
                <Field label="SGK (Bağ-Kur) kesintisi %">
                  {(id) => (
                    <input id={id} inputMode="decimal" className={`${inputClass} text-right`} value={sgkOrani} onChange={(e) => setSgkOrani(e.target.value.replace(/[^\d.,]/g, ''))} />
                  )}
                </Field>
              </div>
            )}
            {IADE(tur) && (
              <Field label="Açıklama">
                {(id) => <input id={id} className={inputClass} value={aciklama} onChange={(e) => setAciklama(e.target.value)} />}
              </Field>
            )}
            <BakiyeEtkisi cari={cari} tur={tur} tutar={toplam.cariTutar} />
          </div>
          <dl className="space-y-1.5 rounded-2xl bg-slate-50 p-4 text-sm ring-1 ring-slate-200/70 ring-inset">
            <Satir l={mustahsil ? 'Brüt tutar' : 'Ara toplam'} v={toplam.araToplam} />
            {toplam.iskontoToplam > 0 && <Satir l="İskonto" v={-toplam.iskontoToplam} />}
            {!mustahsil && kdvDagilim.map(([oran, kdv]) => <Satir key={oran} l={`KDV %${oran}`} v={kdv} />)}
            {!mustahsil && kdvDagilim.length === 0 && <Satir l="KDV" v={0} />}
            {mustahsil ? (
              <>
                <Satir l="Ürün bedeli" v={toplam.genelToplam} />
                <Satir l={`GV stopajı %${stopajOrani}`} v={-toplam.stopaj} />
                <Satir l={`SGK kesintisi %${sayi(sgkOrani)}`} v={-toplam.sgkKesinti} />
              </>
            ) : null}
            <div className="mt-2 flex items-baseline justify-between border-t border-slate-200 pt-2">
              <dt className="font-semibold text-slate-900">{mustahsil ? 'Net ödenecek' : 'Genel toplam'}</dt>
              <dd className="text-lg font-semibold text-slate-900 tabular-nums">{formatMoney(toplam.cariTutar)}</dd>
            </div>
            <p className="text-right text-xs text-slate-500">Cari kartına {yon === 'borc' ? 'borç' : 'alacak'} yazılır</p>
          </dl>
        </div>
      </div>
    </Modal>
  );
}

function Satir({ l, v }: { l: string; v: number }) {
  return (
    <div className="flex justify-between text-slate-600">
      <dt>{l}</dt>
      <dd className="tabular-nums">{v < 0 ? `− ${formatMoney(-v)}` : formatMoney(v)}</dd>
    </div>
  );
}

/** Satıra bağlı stokun kalan miktarı; çıkışta yetersizse uyarır. */
function StokBilgisi({ stokId, miktar, cikis, onKaldir }: { stokId?: string; miktar: number; cikis: boolean; onKaldir: () => void }) {
  const store = useCariStore();
  const st = store.stokById(stokId);
  if (!st) return null;
  const hizmet = st.tur === 'hizmet';
  const kalan = store.stokHesabi(st.id).ozet.kalan;
  const yetersiz = !hizmet && cikis && miktar > kalan;
  return (
    <div className="col-span-6 -mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] lg:order-last lg:col-span-full">
      <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5 font-medium text-brand-700">
        <BoxIcon className="size-3" />
        <span className="font-mono">{st.kod}</span>
        <button type="button" aria-label="Stok bağlantısını kaldır" onClick={onKaldir} className="-mr-1 grid size-4 place-items-center rounded-full hover:bg-brand-100">
          <CloseIcon className="size-3" />
        </button>
      </span>
      {hizmet ? (
        <span className="text-slate-500">Hizmet · stok hareketi oluşmaz</span>
      ) : (
        <span className={yetersiz ? 'font-medium text-amber-700' : 'text-slate-500'}>
          Kalan {formatMiktar(kalan)} {st.birim}
          {yetersiz && ` · yetersiz, stok ${formatMiktar(kalan - miktar)} ${st.birim} olacak`}
        </span>
      )}
    </div>
  );
}
