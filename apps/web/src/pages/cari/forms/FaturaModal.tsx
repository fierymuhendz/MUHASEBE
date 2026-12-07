import { useMemo, useState } from 'react';
import { TarihInput } from '@/components/TarihInput';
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
  faturaIadeMi,
  faturaPerakendeMi,
  faturaOdemeTipi,
  formatMoney,
  type FaturaOdemeTipi,
  type CariKart,
  type Fatura,
  type FaturaSatiri,
  type FaturaTuru,
  type StokKart,
  yuvarlamaSatiriMi,
} from '@muhasebe/shared';
import { useKirli } from '@/components/useKirli';
import { Modal } from '@/components/Modal';
import { MoneyInput } from '@/components/MoneyInput';
import { Button, Field, gunEkle, inputClass } from '@/components/form';
import { BoxIcon, CloseIcon, PlusIcon, TrashIcon } from '@/components/icons';
import { BIRIMLER } from '@/data/cariData';
import { useCariStore } from '@/data/cariStore';
import { FATURA_BELGE_SLOTLARI, useBelgeAlani } from '@/components/belge/belgeAlani';
import { Bakiye, CariAvatar, IslemSimge, cariAdi } from '../cariUi';
import { CariSecici } from './CariSecici';
import { BakiyeEtkisi, Segment } from './ortak';
import { islemTarihi, yilAraligi } from '@/data/calismaYili';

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
const bosSatir = (kdv = 20): SatirForm => ({
  key: satirKey++,
  aciklama: '',
  miktar: '1',
  birim: 'Adet',
  birimFiyat: null,
  iskonto: '',
  kdvOrani: kdv,
});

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

const IADE = faturaIadeMi;


interface Props {
  tur: FaturaTuru;
  /** Cari kartından açılınca sabit cari; verilmezse formda cari seçilir (perakendede isteğe bağlı). */
  cari?: CariKart;
  onClose: () => void;
  onSaved: (mesaj: string, fatura: Fatura) => void;
  /** Düzenleme: mevcut fatura (form dolu açılır). */
  duzenle?: Fatura;
}

const sayiYaz = (n: number | undefined) => (n ? String(n).replace('.', ',') : '');

/** Stok seçim listesindeki görünen metin. */
const stokEtiket = (s: StokKart) => `${s.kod} · ${s.ad}`;

export function FaturaModal({ tur: ilkTur, cari: sabitCari, duzenle, onClose, onSaved }: Props) {
  const store = useCariStore();
  const [tur, setTur] = useState<FaturaTuru>(ilkTur);
  const mustahsil = tur === 'mustahsil-makbuzu';
  const perakende = faturaPerakendeMi(tur);
  const [cariId, setCariId] = useState<string | null>(sabitCari?.id ?? duzenle?.cariId ?? null);
  const cari = sabitCari ?? store.cariById(cariId ?? undefined);
  const [cariSecAcik, setCariSecAcik] = useState(!sabitCari && !duzenle && !faturaPerakendeMi(ilkTur));
  // Ödeme şekli (vade takibi): peşin / vadeli / açık hesap. Perakendede peşin = kasaya yazılır.
  const [odemeTipi, setOdemeTipi] = useState<FaturaOdemeTipi>(() =>
    duzenle ? (faturaOdemeTipi(duzenle) ?? (faturaPerakendeMi(duzenle.tur) ? 'acik-hesap' : 'pesin')) : faturaPerakendeMi(ilkTur) ? 'pesin' : sabitCari?.vadeGun ? 'vadeli' : 'acik-hesap',
  );
  const aktifKasalar = store.kasalar.filter((k) => k.aktif);
  const [kasaId, setKasaId] = useState(duzenle?.kasaId ?? store.varsayilanKasa?.id ?? '');
  const [musteriAdi, setMusteriAdi] = useState(duzenle?.musteriAdi ?? '');
  const [musteriVergiNo, setMusteriVergiNo] = useState(duzenle?.musteriVergiNo ?? '');
  const pesin = perakende && odemeTipi === 'pesin';
  /** Ödeme şekli seçimi: iade faturalarında yok (perakende iadede yalnızca peşin / açık hesap). */
  const odemeSecimi = !IADE(tur) || perakende;
  const [tarih, setTarih] = useState(duzenle?.tarih ?? islemTarihi());
  const [vadeTarihi, setVadeTarihi] = useState(duzenle?.vadeTarihi ?? gunEkle(duzenle?.tarih ?? islemTarihi(), sabitCari?.vadeGun ?? 0));
  const [kayitHatasi, setKayitHatasi] = useState('');
  const belge = useBelgeAlani(FATURA_BELGE_SLOTLARI);
  const [belgeNo, setBelgeNo] = useState(() => duzenle?.belgeNo ?? store.sonrakiBelgeNo(ilkTur));
  const [belgeNoElle, setBelgeNoElle] = useState(!!duzenle);
  const [iadeFaturaNo, setIadeFaturaNo] = useState(duzenle?.iadeFaturaNo ?? '');
  const [aciklama, setAciklama] = useState(duzenle?.aciklama ?? '');
  const [satirlar, setSatirlar] = useState<SatirForm[]>(() =>
    duzenle
      ? duzenle.satirlar.map((s) => ({
          key: satirKey++,
          stokId: s.stokId,
          aciklama: s.aciklama,
          miktar: sayiYaz(s.miktar),
          birim: s.birim,
          birimFiyat: s.birimFiyat,
          iskonto: sayiYaz(s.iskontoOrani),
          kdvOrani: s.kdvOrani,
        }))
      : [bosSatir(mustahsil ? 0 : 20)],
  );
  const [stopajOrani, setStopajOrani] = useState(duzenle?.stopajOrani ?? 2);
  const [sgkOrani, setSgkOrani] = useState(duzenle?.sgkKesintiOrani != null ? sayiYaz(duzenle.sgkKesintiOrani) || '0' : '1');
  const [denendi, setDenendi] = useState(false);
  // Kaydedilmemiş değişiklik varken Esc / dışarı tıklama onay sorar (çok satırlı fatura yanlışlıkla kaybolmasın).
  const kirli = useKirli({ tur, cariId, odemeTipi, kasaId, musteriAdi, musteriVergiNo, tarih, vadeTarihi, belgeNo, iadeFaturaNo, aciklama, satirlar, stopajOrani, sgkOrani });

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
  const toplam = faturaHesapla({
    tur,
    satirlar: girisSatirlari,
    stopajOrani,
    sgkKesintiOrani: sayi(sgkOrani),
  });

  const kdvDagilim = useMemo(() => {
    const m = new Map<number, number>();
    for (const s of girisSatirlari) {
      const t = faturaSatirHesapla(s);
      if (t.kdv) m.set(s.kdvOrani, (m.get(s.kdvOrani) ?? 0) + t.kdv);
    }
    return [...m.entries()].sort((a, b) => a[0] - b[0]);
  }, [girisSatirlari]);

  // Aktarılmış faturadaki yuvarlama satırının birim fiyatı eksi olabilir (Zirve tutarıyla eşit kalsın diye).
  const gecerliSatirlar = girisSatirlari.filter((s) => s.aciklama && s.miktar > 0 && (s.birimFiyat > 0 || (yuvarlamaSatiriMi(s) && s.birimFiyat !== 0)));
  const kasaBakiye = kasaId ? store.kasaBakiyesi(kasaId) : 0;
  const hata = !belgeNo.trim()
    ? 'Belge no zorunlu.'
    : !cari && !perakende
      ? 'Cari kart seçin.'
      : !cari && !pesin
        ? 'Açık hesap (veresiye) satışta cari kart seçin.'
        : pesin && !kasaId
          ? 'Tahsilatın yazılacağı kasayı seçin.'
          : odemeTipi === 'vadeli' && !IADE(tur) && !vadeTarihi
            ? 'Vadeli faturada vade tarihini girin.'
            : odemeTipi === 'vadeli' && !IADE(tur) && vadeTarihi < tarih
              ? 'Vade tarihi fatura tarihinden önce olamaz.'
          : gecerliSatirlar.length === 0
            ? 'En az bir satırda açıklama, miktar ve birim fiyat girin.'
            : gecerliSatirlar.length !== girisSatirlari.length
              ? 'Eksik satırları tamamlayın veya silin.'
              : toplam.cariTutar <= 0
                ? 'Toplam sıfırdan büyük olmalı.'
                : pesin && tur === 'perakende-satis-iade-faturasi' && toplam.cariTutar > kasaBakiye
                  ? `Kasa bakiyesi yetersiz (mevcut ${formatMoney(kasaBakiye)}).`
                  : '';

  function turDegistir(t: FaturaTuru) {
    setTur(t);
    if (faturaIadeMi(t) && odemeTipi === 'vadeli') setOdemeTipi('acik-hesap');
    if (faturaPerakendeMi(t) !== perakende) setOdemeTipi(faturaPerakendeMi(t) ? 'pesin' : 'acik-hesap');
    if (!belgeNoElle) setBelgeNo(store.sonrakiBelgeNo(t));
    if (faturaPerakendeMi(t) !== perakende && !sabitCari && !cari) setCariSecAcik(!faturaPerakendeMi(t));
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
    guncelle(key, {
      stokId: st.id,
      aciklama: st.ad,
      birim: st.birim,
      birimFiyat: faturaListeFiyati(tur, st) || null,
      kdvOrani: mustahsil ? 0 : st.kdvOrani,
    });
  }

  function cariSec(id: string) {
    setCariId(id);
    setCariSecAcik(false);
    const c = store.cariById(id);
    if (c) setVadeTarihi(gunEkle(tarih, c.vadeGun ?? 0));
  }

  async function kaydet() {
    setDenendi(true);
    setKayitHatasi('');
    if (hata) return;
    let fatura!: Fatura;
    try {
      await belge.kaydet(() => {
        fatura = store.faturaKaydet({
        tur,
        cariId: cari?.id,
        musteriAdi: perakende && !cari ? musteriAdi.trim() || undefined : undefined,
        musteriVergiNo: perakende && !cari ? musteriVergiNo.trim() || undefined : undefined,
        kasaId: pesin ? kasaId : undefined,
        tarih,
        odemeTipi: IADE(tur) ? undefined : odemeTipi,
        vadeTarihi: !IADE(tur) && odemeTipi === 'vadeli' ? vadeTarihi : undefined,
        belgeNo: belgeNo.trim(),
        iadeFaturaNo: IADE(tur) ? iadeFaturaNo.trim() || undefined : undefined,
        satirlar: girisSatirlari,
        stopajOrani: mustahsil ? stopajOrani : undefined,
        sgkKesintiOrani: mustahsil ? sayi(sgkOrani) : undefined,
        aciklama: aciklama.trim(),
        });
      });
    } catch (e) {
      setKayitHatasi(e instanceof Error ? e.message : 'Fatura kaydedilemedi.');
      return;
    }
    onSaved(`${CARI_ISLEM_ETIKET[tur]} ${duzenle ? 'güncellendi' : 'kaydedildi'} · ${formatMoney(toplam.cariTutar)}`, fatura);
  }

  const yon = CARI_ISLEM_YON[tur];

  return (
    <Modal
      open
      onClose={onClose}
      kirli={kirli}
      size="xl"
      title={duzenle ? `${CARI_ISLEM_ETIKET[tur]} · düzenle` : CARI_ISLEM_ETIKET[tur]}
      subtitle={cari ? `${cariAdi(cari)} · ${cari.kod}` : perakende ? musteriAdi.trim() || 'Perakende müşteri' : 'Cari seçilmedi'}
      icon={<IslemSimge tur={tur} className="size-10" />}
      footer={
        <>
          {/* Toplamlar her zaman görünür: kaydetmeden önce kaydırmaya gerek yok. */}
          <div className="mr-auto min-w-0">
            {((denendi && hata) || kayitHatasi) ? (
              <p className="text-xs text-rose-600">{kayitHatasi || hata}</p>
            ) : (
              <p className="hidden text-xs text-slate-500 tabular-nums sm:block">
                {mustahsil ? 'Brüt' : 'Ara toplam'} {formatMoney(toplam.araToplam)}
                {!mustahsil && <> · KDV {formatMoney(toplam.kdvToplam)}</>}
              </p>
            )}
            <p className="text-sm text-slate-600">
              {mustahsil ? 'Net ödenecek' : 'Genel toplam'} <span className="text-lg font-semibold text-slate-900 tabular-nums">{formatMoney(toplam.cariTutar)}</span>
            </p>
          </div>
          <Button variant="secondary" onClick={onClose}>
            Vazgeç
          </Button>
          <Button onClick={kaydet}>{duzenle ? 'Değişiklikleri kaydet' : 'Kaydet'}</Button>
        </>
      }
    >
      <div className="space-y-5">
        {/* Tür seçimi */}
        <Field label="Belge türü" className="sm:max-w-xs">
          {(id) => (
            <select id={id} className={inputClass} value={tur} onChange={(e) => turDegistir(e.target.value as FaturaTuru)}>
              {FATURA_TURLERI.map((t) => (
                <option key={t} value={t}>
                  {CARI_ISLEM_ETIKET[t]}
                </option>
              ))}
            </select>
          )}
        </Field>

        {/* Cari / perakende müşteri */}
        {!sabitCari && (
          <section aria-label="Cari kart" className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                {perakende ? 'Müşteri' : 'Cari kart'}
                {perakende && <span className="ml-1.5 text-xs font-normal text-slate-500">cari kart isteğe bağlı</span>}
              </h3>
              {cari && !cariSecAcik && (
                <div className="flex gap-1">
                  <Button variant="ghost" onClick={() => setCariSecAcik(true)}>
                    Değiştir
                  </Button>
                  {perakende && (
                    <Button variant="ghost" onClick={() => setCariId(null)}>
                      Kaldır
                    </Button>
                  )}
                </div>
              )}
            </div>
            {cariSecAcik ? (
              <div className="space-y-2">
                <CariSecici seciliId={cariId} onSelect={cariSec} autoFocus />
                {(perakende || cari) && (
                  <button type="button" onClick={() => setCariSecAcik(false)} className="text-xs font-medium text-slate-500 hover:text-slate-800">
                    {perakende && !cari ? 'Cari seçmeden devam et (perakende müşteri)' : 'Vazgeç'}
                  </button>
                )}
              </div>
            ) : cari ? (
              <div className="flex items-center gap-3 rounded-2xl bg-slate-50 px-3 py-2.5 ring-1 ring-slate-200/70 ring-inset">
                <CariAvatar cari={cari} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-900">{cariAdi(cari)}</p>
                  <p className="font-mono text-xs text-slate-500">{cari.kod}</p>
                </div>
                <Bakiye kurus={store.hareketlerOf(cari.id).reduce((t, h) => t + h.borc - h.alacak, 0)} className="text-sm font-medium" />
              </div>
            ) : (
              <div className="grid gap-3 rounded-2xl border border-dashed border-slate-300 p-3 sm:grid-cols-[1fr_12rem_auto] sm:items-end">
                <Field label="Alıcı adı" hint="Boş bırakılırsa “Perakende müşteri”">
                  {(id) => <input id={id} className={inputClass} value={musteriAdi} onChange={(e) => setMusteriAdi(e.target.value)} placeholder="Perakende müşteri" />}
                </Field>
                <Field label="TCKN / VKN">
                  {(id) => (
                    <input
                      id={id}
                      inputMode="numeric"
                      className={`${inputClass} font-mono`}
                      value={musteriVergiNo}
                      onChange={(e) => setMusteriVergiNo(e.target.value.replace(/\D/g, '').slice(0, 11))}
                    />
                  )}
                </Field>
                <Button variant="secondary" onClick={() => setCariSecAcik(true)}>
                  Cari kart seç
                </Button>
              </div>
            )}
          </section>
        )}

        {/* Ödeme şekli: peşin / vadeli / açık hesap (vade takibi) */}
        {odemeSecimi && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={tur === 'perakende-satis-iade-faturasi' ? 'İade ödemesi' : 'Ödeme şekli'}>
              {() => (
                <Segment<FaturaOdemeTipi>
                  label="Ödeme şekli"
                  value={odemeTipi}
                  onChange={setOdemeTipi}
                  options={[
                    { value: 'pesin', label: perakende ? 'Peşin (kasa)' : 'Peşin' },
                    ...(IADE(tur) ? [] : [{ value: 'vadeli' as const, label: 'Vadeli' }]),
                    { value: 'acik-hesap', label: 'Açık hesap' },
                  ]}
                />
              )}
            </Field>
            {pesin ? (
              <Field label="Kasa" required hint={kasaId ? `Kasa bakiyesi ${formatMoney(kasaBakiye)}` : undefined}>
                {(id) => (
                  <select id={id} className={inputClass} value={kasaId} onChange={(e) => setKasaId(e.target.value)}>
                    {aktifKasalar.map((k) => (
                      <option key={k.id} value={k.id}>
                        {k.ad} ({k.kod})
                      </option>
                    ))}
                  </select>
                )}
              </Field>
            ) : (
              <p className="self-end rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600 ring-1 ring-slate-200 ring-inset">
                {odemeTipi === 'pesin'
                  ? `Peşin fatura vade takibine girmez. ${CARI_ISLEM_YON[tur] === 'borc' ? 'Tahsilatı' : 'Ödemeyi'} kasa/banka fişiyle ayrıca kaydedin.`
                  : odemeTipi === 'vadeli'
                    ? 'Vade tarihine kadar "Vadesi gelmeyenler", sonra ödendi işaretlenene kadar "Vadesi gelenler" listesinde görünür.'
                    : perakende
                      ? `Açık hesapta tutar cari karta ${tur === 'perakende-satis-iade-faturasi' ? 'alacak' : 'borç'} yazılır; cari kart seçimi zorunludur.`
                      : 'Vadesiz; ödendi işaretlenene kadar "Açık hesap" listesinde görünür.'}
              </p>
            )}
          </div>
        )}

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
              <TarihInput
                id={id}
                className={inputClass}
                {...yilAraligi()}
                value={tarih}
                onChange={(e) => {
                  setTarih(e.target.value);
                  if (e.target.value) setVadeTarihi(gunEkle(e.target.value, cari?.vadeGun ?? 0));
                }}
              />
            )}
          </Field>
          {IADE(tur) ? (
            <Field label="İade edilen fatura no" className="col-span-2">
              {(id) => (
                <input
                  id={id}
                  list="iade-edilecek-faturalar"
                  className={`${inputClass} font-mono`}
                  value={iadeFaturaNo}
                  onChange={(e) => setIadeFaturaNo(e.target.value)}
                  placeholder={tur === 'perakende-satis-iade-faturasi' ? 'Örn. PSF-2026-0002' : 'Örn. SF-2026-0466'}
                />
              )}
            </Field>
          ) : odemeTipi !== 'vadeli' ? (
            <Field label="Vade">{(id) => <input id={id} disabled className={`${inputClass} bg-slate-50 text-slate-500`} value={odemeTipi === 'pesin' ? 'Peşin' : 'Vadesiz (açık hesap)'} />}</Field>
          ) : (
            <Field label="Vade tarihi" required hint={cari?.vadeGun ? `Kart vadesi: ${cari.vadeGun} gün` : undefined}>
              {(id) => <TarihInput id={id} className={inputClass} value={vadeTarihi} onChange={(e) => setVadeTarihi(e.target.value)} />}
            </Field>
          )}
          {!IADE(tur) && <Field label="Açıklama">{(id) => <input id={id} className={inputClass} value={aciklama} onChange={(e) => setAciklama(e.target.value)} />}</Field>}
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
                    className="dokunma-serbest dokunma-genis col-start-6 grid size-9 place-items-center justify-self-end rounded-xl text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30 lg:order-last lg:col-start-auto lg:size-8"
                  >
                    <TrashIcon className="size-4" />
                  </button>
                  <input
                    aria-label={`${i + 1}. satır miktar`}
                    inputMode="decimal"
                    className={`${inputClass} col-span-2 text-right tabular-nums lg:col-span-1`}
                    value={s.miktar}
                    onChange={(e) =>
                      guncelle(s.key, {
                        miktar: e.target.value.replace(/[^\d.,]/g, ''),
                      })
                    }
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
                    onChange={(e) =>
                      guncelle(s.key, {
                        iskonto: e.target.value.replace(/[^\d.,]/g, ''),
                      })
                    }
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
                  <p className={`text-right text-sm font-semibold text-slate-900 tabular-nums ${mustahsil ? 'col-span-4' : 'col-span-2'} lg:col-span-1`}>{formatMoney(t.net)}</p>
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
          <datalist id="iade-edilecek-faturalar">
            {store.faturalar
              .filter((f) => (tur === 'satis-iade-faturasi' ? f.tur === 'satis-faturasi' : tur === 'alis-iade-faturasi' ? f.tur === 'alis-faturasi' : f.tur === 'perakende-satis-faturasi'))
              .filter((f) => !cari || f.cariId === cari.id)
              .map((f) => (
                <option key={f.id} value={f.belgeNo} />
              ))}
          </datalist>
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
                  {(id) => <input id={id} inputMode="decimal" className={`${inputClass} text-right`} value={sgkOrani} onChange={(e) => setSgkOrani(e.target.value.replace(/[^\d.,]/g, ''))} />}
                </Field>
              </div>
            )}
            {IADE(tur) && <Field label="Açıklama">{(id) => <input id={id} className={inputClass} value={aciklama} onChange={(e) => setAciklama(e.target.value)} />}</Field>}
            {cari && !pesin && <BakiyeEtkisi cari={cari} tur={tur} tutar={toplam.cariTutar} />}
            {pesin && kasaId && (
              <KasaEtkisi kasaAd={store.kasaById(kasaId)?.ad ?? ''} mevcut={kasaBakiye} tutar={tur === 'perakende-satis-iade-faturasi' ? -toplam.cariTutar : toplam.cariTutar} cariVar={!!cari} />
            )}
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
            <p className="text-right text-xs text-slate-500">
              {pesin ? `Kasaya ${tur === 'perakende-satis-iade-faturasi' ? 'çıkış' : 'giriş'} yazılır` : `Cari kartına ${yon === 'borc' ? 'borç' : 'alacak'} yazılır`}
            </p>
          </dl>
        </div>

        {/* Belgeler: fatura ve irsaliye görüntüsü / dosyası */}
        {belge.alan}
      </div>
    </Modal>
  );
}

/** Peşin perakende faturada kasa bakiyesine etki. */
function KasaEtkisi({ kasaAd, mevcut, tutar, cariVar }: { kasaAd: string; mevcut: number; tutar: number; cariVar: boolean }) {
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-3 divide-x divide-slate-200/70 rounded-2xl bg-slate-50 text-center ring-1 ring-slate-200/70 ring-inset">
        <div className="px-2 py-3">
          <p className="truncate text-xs font-medium text-slate-500">{kasaAd} bakiyesi</p>
          <p className="mt-0.5 text-sm font-semibold text-slate-900 tabular-nums">{formatMoney(mevcut)}</p>
        </div>
        <div className="px-2 py-3">
          <p className="text-xs font-medium text-slate-500">{tutar >= 0 ? 'Kasaya girer' : 'Kasadan çıkar'}</p>
          <p className={`mt-0.5 text-sm font-semibold tabular-nums ${tutar >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
            {tutar >= 0 ? '+' : '−'} {formatMoney(Math.abs(tutar))}
          </p>
        </div>
        <div className="px-2 py-3">
          <p className="text-xs font-medium text-slate-500">İşlem sonrası</p>
          <p className={`mt-0.5 text-sm font-semibold tabular-nums ${mevcut + tutar < 0 ? 'text-rose-700' : 'text-slate-900'}`}>{formatMoney(mevcut + tutar)}</p>
        </div>
      </div>
      {cariVar && <p className="text-xs text-slate-500">Cari ekstresine fatura ve aynı belge no ile peşin {tutar >= 0 ? 'tahsilat' : 'ödeme'} birlikte yazılır; bakiye değişmez.</p>}
    </div>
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
    <div className="col-span-6 -mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs lg:order-last lg:col-span-full">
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
