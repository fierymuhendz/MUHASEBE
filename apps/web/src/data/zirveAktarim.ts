/**
 * Zirve Finansman'dan içe aktarma: okunan raporlardan (bkz. `packages/shared/src/zirve.ts` ve
 * `zirveRaporlar.ts`) depoya yazılacak paketi hazırlar ve depoya uygular.
 *
 * Kurallar:
 *  - Kimlikler Zirve'deki kod + tarih + evrak türü + evrak no'dan türetilir; aynı rapor tekrar aktarılırsa
 *    önceki Zirve kayıtları yenileriyle DEĞİŞİR, çift kayıt oluşmaz. Elle girilmiş kayıtlara dokunulmaz.
 *    Cari kayıtları `zirve_<kod>_…`, kasa `zkh_…`, banka `zbh_…`, stok `zsh_…`, perakende fatura `zpf_…`/`zpif_…`,
 *    kasa-banka transferi `ztr_…`, virman `zvr_…`, çek `zcek_m_<portföy>` (müşteri) / `zcek_k_<portföy>` (kendi).
 *  - Cari kartı Zirve koduyla eşleşir: aynı kodlu kart varsa güncellenir, yoksa açılır.
 *  - Aynı işlem birden çok raporda görünür; tek işlem olarak bağlanır (ortak `islemId`):
 *      cari Tahsilat/Ödeme Fişi ↔ kasa kalemi, cari Gelen/Gönderilen Havale ↔ banka satırı (tarih + tutar, ad),
 *      kasa ↔ banka transferi (Bankaya Yatırılan / Bankadan Çekilen), iki banka arasındaki virman,
 *      perakende satış: stok satırları + kasadaki "Nolu Fatura Tahsilatı", alış/satış faturası ↔ stok satırları.
 *  - Cari ekstresinde olmayan (yıl içinde hesabı kapanmış) carilerin hareketleri banka/kasa/stok raporlarından,
 *    adları Cari Hesap Listesi'nden bulunarak yeniden oluşturulur.
 *  - Hiçbir yere bağlanamayan kasa/banka kalemi "Diğer giriş/çıkış" olur; bakiyeler her zaman Zirve ile aynı kalır.
 *  - Vade takibi: ekstredeki tahsilat/ödemeler faturalara eskiden yeniye (FIFO) eşleştirilir.
 */
import {
  YUVARLAMA_FARKI_ACIKLAMA,
  CARI_ISLEM_ETIKET,
  faturaHesapla,
  faturaSatirHesapla,
  zirveKasaKalemCoz,
  type BankaHareket,
  type BankaHesabi,
  type BankaIslemTuru,
  type CariHareket,
  type CariIslemTuru,
  type CariKart,
  type Cek,
  type CekDurum,
  type Fatura,
  type FaturaGirisi,
  type FaturaOdemeIsareti,
  type FaturaSatiri,
  type FaturaTuru,
  type Kasa,
  type KasaHareket,
  type KasaIslemTuru,
  type StokHareket,
  type StokHareketTuru,
  type StokKart,
  type ZirveBankaSonuc,
  type ZirveCariBilgi,
  type ZirveCek,
  type ZirveCekListesiSonuc,
  type ZirveEkstreSonuc,
  type ZirveHareket,
  type ZirveKasaSonuc,
  type ZirveStokHareket,
  type ZirveStokSonuc,
} from '@muhasebe/shared';
import type { State } from './cariStore';

/** Okunan altı Zirve raporu (aktarım için hepsi zorunlu). */
export interface ZirveGirdi {
  ekstre: ZirveEkstreSonuc;
  liste: ZirveCariBilgi[];
  kasa: ZirveKasaSonuc;
  banka: ZirveBankaSonuc;
  stok: ZirveStokSonuc;
  cekListesi: ZirveCekListesiSonuc;
}

/** Depoya tek seferde yazılan aktarım paketi (veri; aksiyon olarak saklanabilir). */
export interface ZirvePaket {
  /** Kayıtları yenilenen carilerin kod kısaltmaları (`zirve_<kod>_` öneki). */
  kodlar: string[];
  cariler: CariKart[];
  stoklar: StokKart[];
  hareketler: CariHareket[];
  faturalar: Fatura[];
  cekler: Cek[];
  faturaOdemeleri: FaturaOdemeIsareti[];
  kasalar?: Kasa[];
  kasaHareketleri?: KasaHareket[];
  bankaHesaplari?: BankaHesabi[];
  bankaHareketleri?: BankaHareket[];
  stokHareketleri?: StokHareket[];
  /** Bu raporlar yüklendiyse o gruptaki önceki Zirve kayıtları tümüyle yenilenir. */
  yenile?: { kasa: boolean; banka: boolean; stok: boolean; cek?: boolean };
}

export interface ZirveCariKontrol {
  kod: string;
  ad: string;
  hareket: number;
  /** Zirve'nin son bakiyesi (kuruş, + borçlu). */
  zirveBakiye: number;
  /** Aktarım sonrası bu programdaki bakiye. */
  bakiye: number;
  tamam: boolean;
}

/** Kasa, banka ve stok kartlarının Zirve'deki son bakiyesiyle karşılaştırması. */
export interface ZirveHesapKontrol {
  tur: 'kasa' | 'banka' | 'stok';
  kod: string;
  ad: string;
  hareket: number;
  /** Kasa/banka: kuruş; stok: miktar. */
  zirve: number;
  aktarilan: number;
  tamam: boolean;
}

/** Cari ekstresinde olmayıp diğer raporlardan yeniden oluşturulan cari. */
export interface ZirveKapaliCari {
  kod: string;
  ad: string;
  hareket: number;
  /** Raporlardan oluşan bakiye (düzeltme öncesi). */
  bakiye: number;
  /** Bakiyeyi sıfırlayan düzeltme dekontu yazıldı mı. */
  duzeltildi: boolean;
}

export interface ZirveSecenekler {
  /**
   * Cari ekstresinde olmayan cariler Zirve'de sıfır bakiyelidir (rapor yalnızca bakiyeli carileri listeler).
   * Raporlarda görünmeyen devir/dekont/çek kayıtları yüzünden kalan farkı bir düzeltme dekontuyla kapatır.
   */
  kapaliSifirla: boolean;
}

export interface ZirveEslesme {
  kasaCari: number;
  bankaCari: number;
  transfer: number;
  virman: number;
  perakende: number;
  cek: number;
  stokFatura: number;
  diger: number;
}

export interface ZirveOnizleme {
  paket: ZirvePaket;
  yeniCari: number;
  guncellenenCari: number;
  yeniStok: number;
  hareketSayisi: number;
  faturaSayisi: number;
  devirSayisi: number;
  cekSayisi: number;
  acikFatura: number;
  kasaHareketi: number;
  bankaHareketi: number;
  stokHareketi: number;
  perakendeFatura: number;
  /** Bu yıl dışında kalan ve aktarılmayan hareketler. */
  yilDisi: number;
  /** Daha önce aktarılmış ve yenilenecek kayıt sayısı. */
  yenilenecek: number;
  kontroller: ZirveCariKontrol[];
  hesapKontrolleri: ZirveHesapKontrol[];
  kapaliCariler: ZirveKapaliCari[];
  eslesme: ZirveEslesme;
  uyarilar: string[];
}

export const ZIRVE_KULLANICI = 'Zirve aktarımı';

/** Kod → kimliklerde güvenle kullanılabilir kısaltma (alt çizgi ayraçtır). */
export const kodSlug = (kod: string) => kod.replace(/[^A-Za-z0-9.-]/g, '-');

const TUR_KISA: Record<string, string> = {
  'Açılış Fişi': 'AC',
  'Satış Faturası': 'SF',
  'Alış Faturası': 'AF',
  'Satış İade Faturası': 'SIF',
  'Alış İade Faturası': 'AIF',
  'Perakende Satış Faturası': 'PSF',
  'Müstahsil Makbuzu': 'MM',
  'Tahsilat Fişi': 'TF',
  'Ödeme Fişi': 'OF',
  'Gelen Havale': 'GH',
  'Gönderilen Havale': 'GNH',
  'Borç Dekontu': 'BD',
  'Alacak Dekontu': 'AD',
  'Çek-Senet Girişi': 'CG',
  'Çek-Senet Çıkışı': 'CC',
};

const FATURA_TUR: Record<string, FaturaTuru> = {
  'Satış Faturası': 'satis-faturasi',
  'Alış Faturası': 'alis-faturasi',
  'Satış İade Faturası': 'satis-iade-faturasi',
  'Alış İade Faturası': 'alis-iade-faturasi',
  'Perakende Satış Faturası': 'perakende-satis-faturasi',
  'Müstahsil Makbuzu': 'mustahsil-makbuzu',
};

const ISLEM_TUR: Record<string, CariIslemTuru> = {
  'Açılış Fişi': 'devir',
  'Tahsilat Fişi': 'tahsilat',
  'Gelen Havale': 'tahsilat',
  'Ödeme Fişi': 'odeme',
  'Gönderilen Havale': 'odeme',
  'Borç Dekontu': 'borc-dekontu',
  'Alacak Dekontu': 'alacak-dekontu',
  'Çek-Senet Girişi': 'cek-giris',
  'Çek-Senet Çıkışı': 'cek-cikis',
};

/** Faturanın beklenen cari yönü (ters yönlü kayıt fatura yerine dekont olarak alınır). */
const FATURA_YON: Record<FaturaTuru, 'borc' | 'alacak'> = {
  'satis-faturasi': 'borc',
  'alis-faturasi': 'alacak',
  'satis-iade-faturasi': 'alacak',
  'alis-iade-faturasi': 'borc',
  'perakende-satis-faturasi': 'borc',
  'perakende-satis-iade-faturasi': 'alacak',
  'mustahsil-makbuzu': 'alacak',
};

const FATURA_KISA: Record<FaturaTuru, string> = {
  'satis-faturasi': 'SF',
  'alis-faturasi': 'AF',
  'satis-iade-faturasi': 'SIF',
  'alis-iade-faturasi': 'AIF',
  'perakende-satis-faturasi': 'PSF',
  'perakende-satis-iade-faturasi': 'PSIF',
  'mustahsil-makbuzu': 'MM',
};

/** islemId'den Zirve cari kod kısaltmasını çıkarır (Zirve cari kaydı değilse undefined). */
export function zirveKodu(islemId: string | undefined): string | undefined {
  if (!islemId?.startsWith('zirve_')) return undefined;
  return islemId.split('_')[1];
}

/** islemId'den Zirve evrak türü kısaltmasını çıkarır (`zirve_<kod>_<tarih>_<tür>_<no>_<n>`). */
const zirveTurKisa = (islemId: string) => islemId.split('_')[3];

const buyukHarf = (s: string) => s.toLocaleUpperCase('tr-TR');
/** Ad karşılaştırması için: büyük harf, tek boşluk, noktalama sadeleşmiş. */
const adNorm = (s: string) =>
  buyukHarf(s)
    .replace(/[^\p{L}\p{N}* ]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
/** İki ad aynı kişiyi gösteriyor mu (raporlar uzun adları kısaltır). */
const adUyar = (a: string, b: string) => {
  const x = adNorm(a);
  const y = adNorm(b);
  if (!x || !y) return false;
  return x === y || (Math.min(x.length, y.length) >= 8 && (x.startsWith(y) || y.startsWith(x)));
};

/** Zirve satırlarından fatura satırları; toplam ekstredeki tutara eşitlenir. */
function faturaSatirlari(h: ZirveHareket, tur: FaturaTuru, tutar: number, stokId: (kod: string) => string): Pick<FaturaGirisi, 'satirlar' | 'stopajOrani'> {
  const satirlar: FaturaSatiri[] = h.kalemler.map((k) => {
    const brutHedef = k.tutar + k.indirim;
    // Birim fiyat iki haneye yuvarlanmış olabilir: kuruş tam sayı kalır (para kuralı), kalan kuruş farkı
    // fatura sonundaki yuvarlama satırına yazılır.
    const birimFiyat = k.miktar > 0 && Math.round(k.miktar * k.birimFiyat) !== brutHedef ? Math.round(brutHedef / k.miktar) : Math.round(k.birimFiyat);
    const iskontoOrani = brutHedef > 0 && k.indirim ? (k.indirim * 100) / brutHedef : 0;
    const kdvOrani = tur !== 'mustahsil-makbuzu' && k.kdv && k.tutar > 0 ? Math.round((k.kdv * 100) / k.tutar) : 0;
    return { stokId: stokId(k.stokKodu), aciklama: `${k.stokKodu} - ${k.stokAdi}`, miktar: k.miktar, birim: k.birim, birimFiyat, iskontoOrani, kdvOrani };
  });
  if (!satirlar.length) {
    satirlar.push({ aciklama: h.aciklama || h.evrakTuru, miktar: 1, birim: 'Adet', birimFiyat: tutar, iskontoOrani: 0, kdvOrani: 0 });
  }
  if (tur === 'mustahsil-makbuzu') {
    // Müstahsilde ekstreye stopaj düşülmüş tutar yazılır.
    const brut = satirlar.reduce((a, s) => a + faturaSatirHesapla({ ...s, kdvOrani: 0 }).toplam, 0);
    const stopajOrani = brut > tutar && brut > 0 ? ((brut - tutar) * 100) / brut : 0;
    return { satirlar, stopajOrani };
  }
  return { satirlar: farkSatiri(tur, satirlar, tutar) };
}

/** Satırların toplamı Zirve tutarından farklıysa (yuvarlama) fark satırı ekler. */
export function farkSatiri(tur: FaturaTuru, satirlar: FaturaSatiri[], tutar: number): FaturaSatiri[] {
  const t = faturaHesapla({ tur, satirlar });
  const fark = tutar - t.cariTutar;
  if (fark === 0) return satirlar;
  return [...satirlar, { aciklama: YUVARLAMA_FARKI_ACIKLAMA, miktar: 1, birim: 'Adet', birimFiyat: fark, iskontoOrani: 0, kdvOrani: 0 }];
}

/** Stok satırlarından fatura satırları (Zirve stok ekstresi KDV hariç net tutar yazar). */
function stokSatirlari(satirlar: { kod: string; ad: string; birim: string; stokId: string; h: ZirveStokHareket }[]): FaturaSatiri[] {
  return satirlar.map(({ kod, ad, birim, stokId, h }) => ({
    stokId,
    aciklama: `${kod} - ${ad}`,
    miktar: h.miktar,
    birim,
    birimFiyat: Math.round(h.miktar > 0 && Math.round(h.miktar * h.birimFiyat) !== h.tutar ? h.tutar / h.miktar : h.birimFiyat),
    iskontoOrani: 0,
    kdvOrani: 0,
  }));
}

/** Havuzdaki aday cari hareket (kasa/banka satırıyla eşleşecek). */
interface HavuzKaydi {
  islemId: string;
  cariId: string;
  ad: string;
  kullanildi: boolean;
}

/** tarih|tutar anahtarlı havuz: önce adı tutan, yoksa ilk boştaki aday alınır. */
class Havuz {
  private m = new Map<string, HavuzKaydi[]>();
  ekle(anahtar: string, k: Omit<HavuzKaydi, 'kullanildi'>) {
    const l = this.m.get(anahtar);
    if (l) l.push({ ...k, kullanildi: false });
    else this.m.set(anahtar, [{ ...k, kullanildi: false }]);
  }
  al(anahtar: string, ad: string | undefined, adZorunlu: boolean): HavuzKaydi | undefined {
    const l = this.m.get(anahtar);
    if (!l) return undefined;
    const bos = l.filter((x) => !x.kullanildi);
    const k = (ad ? bos.find((x) => adUyar(x.ad, ad)) : undefined) ?? (adZorunlu ? undefined : bos[0]);
    if (k) k.kullanildi = true;
    return k;
  }
  get kalan() {
    let n = 0;
    for (const l of this.m.values()) n += l.filter((x) => !x.kullanildi).length;
    return n;
  }
}

/**
 * Altı Zirve raporundan aktarım paketini ve önizlemesini hazırlar. `liste` (cari hesap listesi) kart
 * bilgilerini ve ekstrede olmayan (kapanmış) carilerin adlarını verir.
 */
export function zirvePaketiHazirla(state: State, girdi: ZirveGirdi, yil: number, secenekler: ZirveSecenekler = { kapaliSifirla: true }): ZirveOnizleme {
  const { ekstre, liste } = girdi;
  const uyarilar = [
    ...ekstre.uyarilar,
    ...girdi.kasa.uyarilar,
    ...girdi.banka.uyarilar,
    ...girdi.stok.uyarilar,
    ...girdi.cekListesi.uyarilar,
  ];
  const simdi = new Date().toISOString();
  const bugun = simdi.slice(0, 10);
  const yilda = (tarih: string) => tarih.startsWith(`${yil}-`);
  const kodaGore = new Map(state.cariler.map((c) => [c.kod, c]));
  const stokKodaGore = new Map(state.stoklar.map((s) => [s.kod, s]));
  const listeKod = new Map(liste.map((c) => [c.kod, c]));
  const ekstreKod = new Map(ekstre.cariler.map((c) => [c.kod, c]));
  const stokIdBul = (kod: string) => stokKodaGore.get(kod)?.id ?? `zs_${kodSlug(kod)}`;

  /* ---------------- Cari kartları ---------------- */
  const cariler: CariKart[] = [];
  const cariIdleri = new Map<string, string>();
  const cariAdlari = new Map<string, string>();
  let yeniCari = 0;
  let guncellenenCari = 0;
  for (const kod of new Set([...listeKod.keys(), ...ekstreKod.keys()])) {
    const b = listeKod.get(kod);
    const e = ekstreKod.get(kod);
    const mevcut = kodaGore.get(kod);
    const ad = (b?.ad || e?.ad || mevcut?.ad || kod).trim();
    const turler = new Set((e?.hareketler ?? []).map((h) => h.evrakTuru));
    const tedarikci = (turler.has('Alış Faturası') || turler.has('Müstahsil Makbuzu')) && !turler.has('Satış Faturası');
    const kart: CariKart = {
      ...(mevcut ?? { id: `zc_${kodSlug(kod)}`, tur: tedarikci ? 'tedarikci' : 'musteri', aktif: true, olusturma: bugun }),
      kod,
      ad,
      soyad: mevcut?.soyad && mevcut.ad === ad ? mevcut.soyad : undefined,
      vergiNo: b?.vergiNo || mevcut?.vergiNo,
      vergiDairesi: b?.vergiDairesi || mevcut?.vergiDairesi,
      telefon: b?.telefon || mevcut?.telefon,
    } as CariKart;
    if (mevcut) guncellenenCari++;
    else yeniCari++;
    cariler.push(kart);
    cariIdleri.set(kod, kart.id);
    cariAdlari.set(kod, ad);
  }
  // Var olan Zirve carileri de ad aramasına girer (yalnızca kasa/banka raporu yüklendiğinde).
  for (const c of state.cariler) if (c.kod && !cariIdleri.has(c.kod) && c.id.startsWith('zc_')) (cariIdleri.set(c.kod, c.id), cariAdlari.set(c.kod, c.ad));

  /** Ad → cari kodu (tam eşleşme; yoksa raporun kısalttığı ad için tek aday). */
  const adIndeks = new Map<string, string[]>();
  for (const [kod, ad] of cariAdlari) {
    const n = adNorm(ad);
    adIndeks.set(n, [...(adIndeks.get(n) ?? []), kod]);
  }
  const adlarListesi = [...adIndeks.keys()];
  const adBulOnbellek = new Map<string, string | undefined>();
  const adBul = (ad: string | undefined): string | undefined => {
    if (!ad) return undefined;
    const n = adNorm(ad);
    if (n.length < 3) return undefined;
    if (adBulOnbellek.has(n)) return adBulOnbellek.get(n);
    let sonuc: string | undefined;
    const tam = adIndeks.get(n);
    if (tam?.length === 1) sonuc = tam[0];
    else if (!tam && n.length >= 8) {
      const aday = adlarListesi.filter((x) => x.startsWith(n) || (x.length >= 8 && n.startsWith(x)));
      const kodlar = aday.flatMap((x) => adIndeks.get(x) ?? []);
      if (kodlar.length === 1) sonuc = kodlar[0];
    }
    adBulOnbellek.set(n, sonuc);
    return sonuc;
  };

  const hareketler: CariHareket[] = [];
  const faturalar: Fatura[] = [];
  const stoklar = new Map<string, StokKart>();
  const odemeler = new Map<string, FaturaOdemeIsareti>();
  const kontroller: ZirveCariKontrol[] = [];
  let yilDisi = 0;
  let devirSayisi = 0;
  /** Çek olayları: ekstredeki çek giriş/çıkışları (sonra çek listesi, kasa ve bankayla birleşir). */
  const cekOlaylari: { tarih: string; islemId: string; cariId: string; cariAd: string; giris: boolean; cek: ZirveCek }[] = [];
  /** Kasa ve banka eşleştirmesi için cari fişleri. */
  const kasaHavuzu = new Havuz();
  const bankaHavuzu = new Havuz();
  const havuzaEkle = (h: CariHareket, ad: string) => {
    const kk = zirveTurKisa(h.islemId);
    const tutar = h.borc || h.alacak;
    const k = { islemId: h.islemId, cariId: h.cariId, ad };
    // Tahsilat fişi kasaya giriş, ödeme fişi kasadan çıkış; havaleler bankada.
    if (kk === 'TF' || kk === 'OF') kasaHavuzu.ekle(`${h.tarih}|${tutar}|${h.alacak ? 'giris' : 'cikis'}`, k);
    if (kk === 'GH' || kk === 'GNH') bankaHavuzu.ekle(`${h.tarih}|${tutar}|${h.alacak ? 'giris' : 'cikis'}`, k);
  };

  /* ---------------- Cari ekstresi ---------------- */
  for (const e of ekstre.cariler) {
    const cariId = cariIdleri.get(e.kod)!;
    const slug = kodSlug(e.kod);
    const tekrar = new Map<string, number>();
    // FIFO eşleştirme kuyrukları (vade takibi): açık borç ve alacak kalemleri.
    const kuyruk: Record<'borc' | 'alacak', { kalan: number; faturaId?: string }[]> = { borc: [], alacak: [] };
    const isaretle = (faturaId: string | undefined, tarih: string, tutar: number) => {
      if (!faturaId) return;
      const id = `zo_${faturaId}`;
      const o = odemeler.get(id);
      odemeler.set(id, {
        id,
        faturaId,
        tarih: o && o.tarih > tarih ? o.tarih : tarih,
        tutar: (o?.tutar ?? 0) + tutar,
        aciklama: 'Zirve aktarımı: ekstredeki tahsilat/ödemelerle otomatik eşleştirildi',
        kullanici: ZIRVE_KULLANICI,
        zaman: simdi,
      });
    };
    let bakiye = 0;
    let sayi = 0;
    for (const h of e.hareketler) {
      if (!yilda(h.tarih)) {
        yilDisi++;
        continue;
      }
      const tutar = h.borc || h.alacak;
      const yon = h.borc ? 'borc' : 'alacak';
      if (!tutar) continue;
      const kk = TUR_KISA[h.evrakTuru] ?? 'X';
      const anahtar = `${h.tarih}_${kk}_${h.evrakNo || '0'}`;
      const n = (tekrar.get(anahtar) ?? 0) + 1;
      tekrar.set(anahtar, n);
      const islemId = `zirve_${slug}_${anahtar}_${n}`;
      const belgeNo = h.evrakNo || `${kk}-${h.tarih}`;
      let faturaTur = FATURA_TUR[h.evrakTuru];
      if (faturaTur && FATURA_YON[faturaTur] !== yon) {
        uyarilar.push(`${e.kod} ${e.ad}: ${h.evrakTuru} ${h.evrakNo} beklenenin tersi yönde; dekont olarak alındı.`);
        faturaTur = undefined;
      }
      let islemTuru: CariIslemTuru = faturaTur ?? ISLEM_TUR[h.evrakTuru] ?? (yon === 'borc' ? 'borc-dekontu' : 'alacak-dekontu');
      if (islemTuru === 'devir') devirSayisi++;
      // Yön her zaman Zirve'deki gibidir (örn. ters kayıtlı tahsilat fişi).
      if (!faturaTur && islemTuru !== 'devir' && (yon === 'borc') !== (islemTuru === 'odeme' || islemTuru === 'borc-dekontu' || islemTuru === 'cek-cikis')) {
        islemTuru = yon === 'borc' ? 'borc-dekontu' : 'alacak-dekontu';
      }
      const etiket = faturaTur ? CARI_ISLEM_ETIKET[faturaTur] : CARI_ISLEM_ETIKET[islemTuru];
      const aciklama = [h.evrakTuru !== etiket ? h.evrakTuru : '', h.aciklama].filter(Boolean).join(' · ') || etiket;
      const vadeTarihi = h.vadeTarihi && h.vadeTarihi !== h.tarih ? h.vadeTarihi : undefined;
      const hareket: CariHareket = {
        id: `${islemId}_h`,
        cariId,
        tarih: h.tarih,
        vadeTarihi: faturaTur ? vadeTarihi : undefined,
        belgeNo,
        islemTuru,
        aciklama,
        borc: h.borc,
        alacak: h.alacak,
        islemId,
      };
      hareketler.push(hareket);
      havuzaEkle(hareket, e.ad);
      sayi++;
      bakiye += h.borc - h.alacak;

      let faturaId: string | undefined;
      if (faturaTur) {
        const iade = faturaTur.includes('iade');
        const vadeli = !!vadeTarihi && vadeTarihi > h.tarih;
        const giris: FaturaGirisi = {
          tur: faturaTur,
          cariId,
          tarih: h.tarih,
          belgeNo,
          odemeTipi: iade ? undefined : vadeli ? 'vadeli' : 'acik-hesap',
          vadeTarihi: !iade && vadeli ? vadeTarihi : undefined,
          aciklama,
          ...faturaSatirlari(h, faturaTur, tutar, stokIdBul),
        };
        const fatura: Fatura = { ...giris, id: `zf_${islemId.slice(6)}`, islemId, toplam: faturaHesapla(giris) };
        faturalar.push(fatura);
        if (!iade) faturaId = fatura.id;
        for (const k of h.kalemler) {
          if (stokKodaGore.has(k.stokKodu)) continue;
          const s = stoklar.get(k.stokKodu);
          const satis = FATURA_YON[faturaTur] === 'borc';
          stoklar.set(k.stokKodu, {
            ...(s ?? {
              id: stokIdBul(k.stokKodu),
              kod: k.stokKodu,
              ad: k.stokAdi,
              tur: 'ticari-mal',
              birim: k.birim,
              kdvOrani: 0,
              alisFiyati: 0,
              satisFiyati: 0,
              aktif: true,
              olusturma: bugun,
            }),
            // Son fiyatlar liste fiyatı olur (rapor tarih sırasıyla gelir).
            ...(satis ? { satisFiyati: Math.round(k.birimFiyat) } : { alisFiyati: Math.round(k.birimFiyat) }),
            ...(k.kdv && k.tutar > 0 ? { kdvOrani: Math.round((k.kdv * 100) / k.tutar) } : {}),
          });
        }
      }

      for (const c of h.cekler) cekOlaylari.push({ tarih: h.tarih, islemId, cariId, cariAd: e.ad, giris: islemTuru === 'cek-giris', cek: c });

      // FIFO: gelen kalem karşı taraftaki en eski açık kalemleri kapatır.
      let kalan = tutar;
      const karsi = kuyruk[yon === 'borc' ? 'alacak' : 'borc'];
      while (kalan > 0 && karsi.length) {
        const ilk = karsi[0]!;
        const m = Math.min(kalan, ilk.kalan);
        ilk.kalan -= m;
        kalan -= m;
        isaretle(ilk.faturaId, h.tarih, m);
        isaretle(faturaId, h.tarih, m);
        if (ilk.kalan === 0) karsi.shift();
      }
      if (kalan > 0) kuyruk[yon].push({ kalan, faturaId });
    }
    const son = e.hareketler[e.hareketler.length - 1];
    kontroller.push({
      kod: e.kod,
      ad: e.ad,
      hareket: sayi,
      zirveBakiye: son?.bakiye ?? 0,
      bakiye,
      // Zirve'nin bakiye sütunu kuruş yuvarlaması içerebilir.
      tamam: Math.abs((son?.bakiye ?? 0) - bakiye) <= 10,
    });
  }

  /* ---------------- Kapanmış cariler (ekstrede olmayan) ---------------- */
  const kapali = new Map<string, { kod: string; tekrar: Map<string, number>; hareket: number; bakiye: number; sonTarih: string }>();
  const kodlarSet = new Set([...ekstreKod.keys()].map(kodSlug));
  /** Ekstrede olmayan bir cariye tek ayaklı hareket yazar; islemId döner. */
  const kapaliHareket = (kod: string, x: { tarih: string; kk: string; evrakNo: string; islemTuru: CariIslemTuru; borc: number; alacak: number; aciklama: string; vadeTarihi?: string }) => {
    let k = kapali.get(kod);
    if (!k) kapali.set(kod, (k = { kod, tekrar: new Map(), hareket: 0, bakiye: 0, sonTarih: x.tarih }));
    if (x.tarih > k.sonTarih) k.sonTarih = x.tarih;
    const anahtar = `${x.tarih}_${x.kk}_${x.evrakNo || '0'}`;
    const n = (k.tekrar.get(anahtar) ?? 0) + 1;
    k.tekrar.set(anahtar, n);
    const islemId = `zirve_${kodSlug(kod)}_${anahtar}_${n}`;
    kodlarSet.add(kodSlug(kod));
    hareketler.push({
      id: `${islemId}_h`,
      cariId: cariIdleri.get(kod)!,
      tarih: x.tarih,
      vadeTarihi: x.vadeTarihi,
      belgeNo: x.evrakNo || `${x.kk}-${x.tarih}`,
      islemTuru: x.islemTuru,
      aciklama: x.aciklama,
      borc: x.borc,
      alacak: x.alacak,
      islemId,
    });
    k.hareket++;
    k.bakiye += x.borc - x.alacak;
    return islemId;
  };
  /** Adı bulunan ve ekstrede olmayan cari. */
  const kapaliCariKodu = (ad: string | undefined) => {
    const kod = adBul(ad);
    if (!kod) return undefined;
    if (ekstreKod.has(kod)) return undefined;
    return kod;
  };

  const eslesme: ZirveEslesme = { kasaCari: 0, bankaCari: 0, transfer: 0, virman: 0, perakende: 0, cek: 0, stokFatura: 0, diger: 0 };
  const hesapKontrolleri: ZirveHesapKontrol[] = [];

  /* ---------------- Stok ---------------- */
  const stokHareketleri: StokHareket[] = [];
  /** Perakende faturalar: tarih|evrak → fatura (kasa kalemiyle bağlanır). */
  const perakende = new Map<string, { fatura: Fatura; satirlar: FaturaSatiri[]; stok: StokHareket[]; tahsilat?: number }>();
  const perakendeNo = new Map<string, string[]>();
  const birimler = new Map<string, string>();
  for (const e of ekstre.cariler) for (const h of e.hareketler) for (const k of h.kalemler) if (!birimler.has(k.stokKodu)) birimler.set(k.stokKodu, k.birim);
  // Fatura dizini: tarih|evrak|tür → faturalar (cari adı ayırır).
  const faturaDizini = new Map<string, Fatura[]>();
  for (const f of faturalar) {
    const a = `${f.tarih}|${f.belgeNo}|${f.tur}`;
    faturaDizini.set(a, [...(faturaDizini.get(a) ?? []), f]);
  }
  const cariAdiId = new Map(cariler.map((c) => [c.id, c.ad]));
  /** Ekstrede bulunmayan alış/satış faturaları (kapanmış cariler): tarih|evrak|tür|kod → satırlar. */
  const yeniFatura = new Map<string, { kod: string; tur: FaturaTuru; tarih: string; evrakNo: string; satirlar: Parameters<typeof stokSatirlari>[0]; stok: StokHareket[] }>();

  for (const k of girdi.stok.kartlar) {
    const mevcut = stokKodaGore.get(k.kod);
    const stokId = stokIdBul(k.kod);
    const birim = mevcut?.birim ?? birimler.get(k.kod) ?? 'Adet';
    if (!mevcut) {
      const sonSatis = [...k.hareketler].reverse().find((h) => h.yon === 'cikis' && /Satış/.test(h.fisTuru) && h.birimFiyat > 0);
      const sonAlis = [...k.hareketler].reverse().find((h) => h.yon === 'giris' && /Alış|Açılış/.test(h.fisTuru) && h.birimFiyat > 0);
      const s = stoklar.get(k.kod);
      stoklar.set(k.kod, {
        ...(s ?? { id: stokId, tur: 'ticari-mal', kdvOrani: 0, aktif: true, olusturma: bugun }),
        kod: k.kod,
        ad: k.ad.trim(),
        birim,
        alisFiyati: sonAlis?.birimFiyat ?? s?.alisFiyati ?? 0,
        satisFiyati: sonSatis?.birimFiyat ?? s?.satisFiyati ?? 0,
      } as StokKart);
    }
    let miktar = 0;
    let sayi = 0;
    let sonTarih = '';
    k.hareketler.forEach((h, i) => {
      if (!yilda(h.tarih)) {
        yilDisi++;
        return;
      }
      const id = `zsh_${kodSlug(k.kod)}_${i}`;
      const tur = h.fisTuru;
      const giris = h.yon === 'giris';
      const hareketTuru: StokHareketTuru = /Açılış/.test(tur)
        ? giris
          ? 'devir'
          : 'fire'
        : /Alış|Müstahsil/.test(tur)
          ? giris
            ? /Müstahsil/.test(tur)
              ? 'mustahsil'
              : 'alis'
            : 'alis-iade'
          : /Satış/.test(tur)
            ? giris
              ? 'satis-iade'
              : 'satis'
            : giris
              ? 'sayim-fazlasi'
              : 'fire';
      const satir: StokHareket = {
        id,
        stokId,
        tarih: h.tarih,
        belgeNo: h.evrakNo || '-',
        hareketTuru,
        miktar: h.miktar,
        birimFiyat: h.birimFiyat,
        tutar: h.tutar,
        islemId: id,
        aciklama: [tur, h.cariAdi].filter(Boolean).join(' · '),
      };
      miktar += giris ? h.miktar : -h.miktar;
      sayi++;
      sonTarih = h.tarih;
      if (/^Perakende/.test(tur)) {
        const iade = /İade/.test(tur);
        const a = `${h.tarih}|${h.evrakNo}|${iade ? 'i' : 's'}`;
        let p = perakende.get(a);
        if (!p) {
          const islemId = `${iade ? 'zpif' : 'zpf'}_${h.tarih}_${h.evrakNo || i}`;
          p = {
            fatura: {
              id: islemId,
              islemId,
              tur: iade ? 'perakende-satis-iade-faturasi' : 'perakende-satis-faturasi',
              tarih: h.tarih,
              belgeNo: h.evrakNo || '-',
              aciklama: `Zirve perakende ${iade ? 'iade ' : ''}faturası`,
              satirlar: [],
              toplam: faturaHesapla({ tur: 'perakende-satis-faturasi', satirlar: [] }),
            },
            satirlar: [],
            stok: [],
          };
          perakende.set(a, p);
          if (!iade) perakendeNo.set(h.evrakNo, [...(perakendeNo.get(h.evrakNo) ?? []), a]);
        }
        p.satirlar.push(...stokSatirlari([{ kod: k.kod, ad: k.ad, birim, stokId, h }]));
        // Ters yönlü perakende satırı (iade gibi) eksi miktar olarak faturaya yazılır.
        if ((iade && !giris) || (!iade && giris)) p.satirlar[p.satirlar.length - 1]!.miktar *= -1;
        satir.islemId = p.fatura.islemId;
        p.stok.push(satir);
      } else if (/Faturası|Müstahsil/.test(tur)) {
        const ft: FaturaTuru = /Müstahsil/.test(tur)
          ? 'mustahsil-makbuzu'
          : /Alış İade/.test(tur)
            ? 'alis-iade-faturasi'
            : /Satış İade/.test(tur)
              ? 'satis-iade-faturasi'
              : /Alış/.test(tur)
                ? 'alis-faturasi'
                : 'satis-faturasi';
        const adaylar = faturaDizini.get(`${h.tarih}|${h.evrakNo}|${ft}`) ?? [];
        // Aynı tarih ve numarada birden çok fatura olabilir; cari adı tutan alınır. Ad başka bir cariyi gösteriyorsa eşleşmez.
        const adiTutan = adaylar.find((x) => adUyar(cariAdiId.get(x.cariId ?? '') ?? '', h.cariAdi));
        const f = adiTutan ?? (adBul(h.cariAdi) ? undefined : adaylar[0]);
        if (f) {
          satir.islemId = f.islemId;
          satir.cariId = f.cariId;
          eslesme.stokFatura++;
        } else {
          const kod = kapaliCariKodu(h.cariAdi);
          if (kod) {
            const a = `${h.tarih}|${h.evrakNo}|${ft}|${kod}`;
            let y = yeniFatura.get(a);
            if (!y) yeniFatura.set(a, (y = { kod, tur: ft, tarih: h.tarih, evrakNo: h.evrakNo, satirlar: [], stok: [] }));
            y.satirlar.push({ kod: k.kod, ad: k.ad, birim, stokId, h });
            y.stok.push(satir);
            satir.cariId = cariIdleri.get(kod);
          } else uyarilar.push(`Stok ${k.kod} ${h.tarih} ${tur} ${h.evrakNo} (${h.cariAdi}): faturası bulunamadı; yalnızca stok hareketi olarak alındı.`);
        }
      }
      stokHareketleri.push(satir);
    });
    // Zirve'nin son bakiyesiyle karşılaştır; fark kalırsa (rapor sırası) düzeltme satırı yazılır.
    const zirveMiktar = k.toplam?.bakiye ?? (k.hareketler.length ? k.hareketler[k.hareketler.length - 1]!.bakiye : 0);
    const fark = Math.round((zirveMiktar - miktar) * 1000) / 1000;
    if (fark !== 0 && sayi) {
      const id = `zsh_${kodSlug(k.kod)}_duzeltme`;
      stokHareketleri.push({
        id,
        stokId,
        tarih: sonTarih,
        belgeNo: 'ZIRVE-FARK',
        hareketTuru: fark > 0 ? 'sayim-fazlasi' : 'fire',
        miktar: Math.abs(fark),
        birimFiyat: 0,
        tutar: 0,
        islemId: id,
        aciklama: 'Zirve bakiye farkı düzeltmesi (raporda sırası karışık satırlar)',
      });
      uyarilar.push(`Stok ${k.kod} ${k.ad}: Zirve bakiyesini tutturmak için ${Math.abs(fark)} ${fark > 0 ? 'giriş' : 'çıkış'} düzeltmesi yazıldı.`);
    }
    hesapKontrolleri.push({ tur: 'stok', kod: k.kod, ad: k.ad, hareket: sayi, zirve: zirveMiktar, aktarilan: Math.round((miktar + fark) * 1000) / 1000, tamam: fark === 0 });
  }

  // Kapanmış carilerin faturaları: stok satırlarından fatura + cari hareketi.
  for (const y of yeniFatura.values()) {
    const satirlar = stokSatirlari(y.satirlar);
    const tutar = faturaHesapla({ tur: y.tur, satirlar }).cariTutar;
    const borc = FATURA_YON[y.tur] === 'borc';
    const islemId = kapaliHareket(y.kod, {
      tarih: y.tarih,
      kk: FATURA_KISA[y.tur],
      evrakNo: y.evrakNo,
      islemTuru: y.tur,
      borc: borc ? tutar : 0,
      alacak: borc ? 0 : tutar,
      aciklama: 'Zirve stok raporundan',
    });
    const giris: FaturaGirisi = {
      tur: y.tur,
      cariId: cariIdleri.get(y.kod),
      tarih: y.tarih,
      belgeNo: y.evrakNo || '-',
      odemeTipi: y.tur.includes('iade') ? undefined : 'acik-hesap',
      aciklama: 'Zirve stok raporundan (cari ekstresinde yok)',
      satirlar,
    };
    faturalar.push({ ...giris, id: `zf_${islemId.slice(6)}`, islemId, toplam: faturaHesapla(giris) });
    for (const s of y.stok) s.islemId = islemId;
    eslesme.stokFatura += y.stok.length;
  }

  /* ---------------- Banka hesapları ---------------- */
  const bankaHesaplari: BankaHesabi[] = [];
  const bankaHareketleri: BankaHareket[] = [];
  /** Kasa ile eşleşecek banka satırları: tarih|tutar|kasa yönü. */
  const transferHavuzu = new Map<string, BankaHareket[]>();
  /** Çek ödemeleri: banka satırı + kendi çekimizin portföy no'su. */
  const bankaCekOdemeleri: { satir: BankaHareket; portfoyNo: string; cekNo: string }[] = [];
  const bankaKoda = new Map(state.bankaHesaplari.map((b) => [b.kod, b]));
  const virmanlar: BankaHareket[] = [];
  girdi.banka.hesaplar.forEach((z, hi) => {
    const mevcut = bankaKoda.get(z.kod);
    const hesapId = mevcut?.id ?? `zb_${kodSlug(z.kod)}`;
    bankaHesaplari.push({
      ...(mevcut ?? {
        id: hesapId,
        paraBirimi: 'TRY',
        varsayilan: !state.bankaHesaplari.length && hi === 0,
        aktif: true,
        olusturma: bugun,
      }),
      kod: z.kod,
      banka: z.ad,
      sube: z.sube ?? mevcut?.sube,
      hesapNo: z.hesapNo ?? mevcut?.hesapNo,
      ad: mevcut?.ad ?? [z.ad, z.sube, z.hesapNo].filter(Boolean).join(' · '),
    } as BankaHesabi);
    const tekrar = new Map<string, number>();
    let bakiye = 0;
    let sayi = 0;
    for (const h of z.hareketler) {
      if (!yilda(h.tarih)) {
        yilDisi++;
        continue;
      }
      const anahtar = `${h.tarih}_${h.evrakNo || '0'}`;
      const n = (tekrar.get(anahtar) ?? 0) + 1;
      tekrar.set(anahtar, n);
      const id = `zbh_${kodSlug(z.kod)}_${anahtar}_${n}`;
      const giris = h.giris > 0;
      const tutar = h.giris || h.cikis;
      const satir: BankaHareket = {
        id,
        bankaHesapId: hesapId,
        tarih: h.tarih,
        belgeNo: h.evrakNo || '-',
        islemTuru: giris ? 'diger-giris' : 'diger-cikis',
        aciklama: [h.fisTuru, h.aciklama].filter(Boolean).join(' · '),
        giris: h.giris,
        cikis: h.cikis,
        islemId: id,
      };
      bakiye += h.giris - h.cikis;
      sayi++;
      const tur = h.fisTuru;
      if (tur === 'Açılış Fişi' && giris) satir.islemTuru = 'devir';
      else if (tur === 'Gelen Havale' || tur === 'Gönderilen Havale') {
        const anahtar2 = `${h.tarih}|${tutar}|${giris ? 'giris' : 'cikis'}`;
        const k = bankaHavuzu.al(anahtar2, h.ad, true) ?? bankaHavuzu.al(anahtar2, h.ad, false);
        satir.islemTuru = giris ? 'gelen-havale' : 'giden-havale';
        if (k) {
          satir.cariId = k.cariId;
          satir.islemId = k.islemId;
          eslesme.bankaCari++;
        } else {
          const kod = kapaliCariKodu(h.ad);
          if (kod) {
            satir.cariId = cariIdleri.get(kod);
            satir.islemId = kapaliHareket(kod, {
              tarih: h.tarih,
              kk: giris ? 'GH' : 'GNH',
              evrakNo: h.evrakNo,
              islemTuru: giris ? 'tahsilat' : 'odeme',
              borc: giris ? 0 : tutar,
              alacak: giris ? tutar : 0,
              aciklama: [tur, h.not].filter(Boolean).join(' · '),
            });
            eslesme.bankaCari++;
          } else {
            satir.islemTuru = giris ? 'diger-giris' : 'diger-cikis';
            uyarilar.push(`Banka ${z.kod} ${h.tarih} ${tur} ${h.evrakNo}: "${h.ad}" carisi bulunamadı; diğer ${giris ? 'giriş' : 'çıkış'} olarak alındı.`);
          }
        }
      } else if (tur === 'Bankaya Yatırılan' || tur === 'Bankadan Çekilen') {
        // Kasa satırıyla eşleşirse para yatırma/çekme olur (kasa bölümünde).
        const a = `${h.tarih}|${tutar}|${giris ? 'cikis' : 'giris'}`;
        transferHavuzu.set(a, [...(transferHavuzu.get(a) ?? []), satir]);
      } else if (tur === 'Banka Virman Fişi') virmanlar.push(satir);
      else if (tur === 'Çek Ödemesi' && !giris) {
        const c = /(\d+)\s*-\s*Çek No\s*:\s*(\S*)/.exec(h.not);
        if (c) bankaCekOdemeleri.push({ satir, portfoyNo: c[1]!, cekNo: c[2]!.replace(/[()]/g, '') });
      } else if (tur === 'Banka Gider Fişi' && !giris) {
        satir.islemTuru = 'masraf';
        satir.masrafTuru = 'diger';
      }
      bankaHareketleri.push(satir);
    }
    const son = z.hareketler[z.hareketler.length - 1];
    hesapKontrolleri.push({ tur: 'banka', kod: z.kod, ad: z.ad, hareket: sayi, zirve: son?.bakiye ?? 0, aktarilan: bakiye, tamam: bakiye === (son?.bakiye ?? 0) });
  });
  // Virman: aynı gün, aynı tutar, ters yön, farklı hesap.
  const acik = new Map<string, BankaHareket[]>();
  for (const v of virmanlar) {
    const tutar = v.giris || v.cikis;
    const karsiAnahtar = `${v.tarih}|${tutar}|${v.giris ? 'cikis' : 'giris'}`;
    const l = acik.get(karsiAnahtar) ?? [];
    const i = l.findIndex((x) => x.bankaHesapId !== v.bankaHesapId);
    if (i >= 0) {
      const k = l.splice(i, 1)[0]!;
      const islemId = `zvr_${k.id.slice(4)}`;
      for (const [a, b] of [
        [v, k],
        [k, v],
      ] as const) {
        a.islemTuru = a.giris ? 'virman-gelen' : 'virman-giden';
        a.karsiBankaHesapId = b.bankaHesapId;
        a.islemId = islemId;
      }
      eslesme.virman++;
    } else {
      const a = `${v.tarih}|${tutar}|${v.giris ? 'giris' : 'cikis'}`;
      acik.set(a, [...(acik.get(a) ?? []), v]);
    }
  }
  const eslesmeyen = [...acik.values()].flat().length;
  if (eslesmeyen) uyarilar.push(`${eslesmeyen} banka virmanının karşı hesabı raporda yok; diğer giriş/çıkış olarak alındı.`);

  /* ---------------- Çekler ---------------- */
  const cekler = new Map<string, Cek>();
  const cariIdAdla = (ad: string) => {
    const kod = adBul(ad);
    return kod ? cariIdleri.get(kod) : undefined;
  };
  const DURUM: Record<string, CekDurum> = {
    Ödendi: 'odendi',
    'İade Alınan': 'iade',
    'İade Edilen': 'iade',
    Çekimiz: 'verildi',
    Portföyde: 'portfoy',
    'Tahsil Edildi': 'tahsil',
    'Ciro Edildi': 'ciro',
  };
  const DURUM_SIRA: CekDurum[] = ['portfoy', 'verildi', 'ciro', 'tahsil', 'iade', 'odendi'];
  // Çek raporu (kendi çeklerimiz ve varsa müşteri çekleri): aynı çek birden çok satırla gelebilir, en son durum alınır.
  const listeCekleri = new Map<string, Cek>();
  for (const c of girdi.cekListesi.cekler) {
    const kendi = c.kendi ?? /^Çekimiz|^Senedimiz/i.test(c.tur);
    const id = `zcek_${kendi ? 'k' : 'm'}_${c.portfoyNo}`;
    const durum = DURUM[c.durum] ?? (kendi ? 'verildi' : 'portfoy');
    const onceki = listeCekleri.get(id);
    if (onceki && DURUM_SIRA.indexOf(onceki.durum) >= DURUM_SIRA.indexOf(durum)) continue;
    const cariId = (c.cariKodu ? cariIdleri.get(c.cariKodu) : undefined) ?? cariIdAdla(c.cariAdi);
    listeCekleri.set(id, {
      id,
      cekNo: c.cekNo || c.portfoyNo,
      banka: c.banka || '—',
      kesideci: kendi ? c.borclu || 'Firmamız' : c.borclu || c.cariAdi,
      vadeTarihi: c.vadeTarihi,
      tutar: c.tutar,
      durum,
      kendiCekimiz: kendi,
      ...(kendi ? { verilenCariId: cariId } : { alinanCariId: cariId }),
      ...(c.girisTarihi ? { girisTarihi: c.girisTarihi } : {}),
    });
  }
  /** Rapor müşteri çeklerini de veriyorsa ("Carilere Göre Çek/Senet Kayıtları") ekstre çekleri bu kayıtlarla eşleşir. */
  const listedeMusteri = [...listeCekleri.values()].some((c) => !c.kendiCekimiz);
  const kullanilanListe = new Set<string>();
  /**
   * Ekstredeki çeki rapordaki kayıtla eşleştirir: ekstre ayrı portföy numarası kullanır, bu yüzden
   * tutar + vade (+ cari) ile bulunur.
   */
  const listeCekiBul = (c: ZirveCek, cariId: string, kendi: boolean) => {
    const adaylar = [...listeCekleri.values()].filter(
      (x) => x.kendiCekimiz === kendi && !kullanilanListe.has(x.id) && x.tutar === c.tutar && x.vadeTarihi === c.vadeTarihi,
    );
    return (
      adaylar.find((x) => (kendi ? x.verilenCariId : x.alinanCariId) === cariId) ??
      adaylar.find((x) => x.id === `zcek_${kendi ? 'k' : 'm'}_${c.portfoyNo}`) ??
      adaylar[0]
    );
  };
  /** Ekstrede olup çek raporunda bulunmayan çekler (rapor vade aralığıyla alınmış olabilir). */
  const raporsuzCekler: string[] = [];
  /** Ekstre portföy no → çek kimliği (kendi / müşteri ayrı). */
  const ekstreCek = new Map<string, string>();
  const ekstreCekId = (o: (typeof cekOlaylari)[number], kendi: boolean) => {
    const anahtar = `${kendi ? 'k' : 'm'}|${o.cek.portfoyNo}`;
    let id = ekstreCek.get(anahtar);
    if (!id) {
      const l = kendi || listedeMusteri ? listeCekiBul(o.cek, o.cariId, kendi) : undefined;
      if (l) kullanilanListe.add(l.id);
      id = l?.id ?? (kendi ? `zcek_k_e${o.cek.portfoyNo}` : listedeMusteri ? `zcek_m_e${o.cek.portfoyNo}` : `zcek_m_${o.cek.portfoyNo}`);
      if (!l && listedeMusteri) raporsuzCekler.push(`${o.cariAd} ${o.cek.vadeTarihi.split('-').reverse().join('.')} vadeli ${o.cek.tutar / 100} TL`);
      ekstreCek.set(anahtar, id);
    }
    return id;
  };
  for (const o of cekOlaylari) {
    const kendi = /^Çekimiz|^Kendi|^Senedimiz/i.test(o.cek.tur);
    const id = ekstreCekId(o, kendi);
    if (kendi) {
      const onceki = cekler.get(id) ?? listeCekleri.get(id);
      if (o.giris) {
        // Verilen kendi çekimiz geri alındı.
        cekler.set(id, { ...(onceki ?? { id, cekNo: o.cek.portfoyNo, banka: '—', kesideci: 'Firmamız', vadeTarihi: o.cek.vadeTarihi, tutar: o.cek.tutar, kendiCekimiz: true }), durum: 'iade', girisIslemId: o.islemId } as Cek);
      } else {
        cekler.set(id, {
          ...(onceki ?? { id, cekNo: o.cek.portfoyNo, banka: '—', kesideci: 'Firmamız', vadeTarihi: o.cek.vadeTarihi, tutar: o.cek.tutar, durum: 'verildi' }),
          kendiCekimiz: true,
          verilenCariId: o.cariId,
          cikisIslemId: o.islemId,
        } as Cek);
      }
    } else {
      const onceki = cekler.get(id) ?? listeCekleri.get(id);
      if (o.giris) {
        cekler.set(id, {
          ...(onceki ?? {}),
          id,
          cekNo: onceki?.cekNo ?? o.cek.portfoyNo,
          banka: onceki?.banka ?? '—',
          kesideci: o.cek.borclu || onceki?.kesideci || o.cariAd,
          vadeTarihi: o.cek.vadeTarihi,
          tutar: o.cek.tutar,
          durum: onceki?.verilenCariId ? 'ciro' : (onceki?.durum ?? 'portfoy'),
          alinanCariId: o.cariId,
          kendiCekimiz: false,
          girisIslemId: o.islemId,
        } as Cek);
      } else {
        cekler.set(id, {
          ...(onceki ?? { id, cekNo: o.cek.portfoyNo, banka: '—', kesideci: o.cek.borclu || buyukHarf(o.cariAd), vadeTarihi: o.cek.vadeTarihi, tutar: o.cek.tutar }),
          // Rapor müşteriye iade edildi diyorsa iade, yoksa ciro.
          durum: onceki?.durum === 'iade' ? 'iade' : 'ciro',
          kendiCekimiz: false,
          verilenCariId: o.cariId,
          cikisIslemId: o.islemId,
        } as Cek);
      }
    }
  }
  if (raporsuzCekler.length)
    uyarilar.push(
      `${raporsuzCekler.length} çek cari ekstresinde var ama çek raporunda yok (rapor bir vade aralığıyla alınmış olabilir); ekstredeki bilgiyle aktarıldı: ${raporsuzCekler.join(', ')}.`,
    );
  // Listede olup ekstrede görünmeyen çekler (önceki yıl ya da kapanmış cari) olduğu gibi gelir.
  for (const c of listeCekleri.values()) if (!cekler.has(c.id) && !kullanilanListe.has(c.id)) cekler.set(c.id, c);
  // Listedeki durum (ödendi/iade) ekstreden daha güncel.
  for (const c of cekler.values()) {
    const l = listeCekleri.get(c.id);
    if (l && DURUM_SIRA.indexOf(l.durum) > DURUM_SIRA.indexOf(c.durum)) c.durum = l.durum;
  }
  // Bankadan ödenen kendi çeklerimiz.
  for (const o of bankaCekOdemeleri) {
    const id = `zcek_k_${o.portfoyNo}`;
    const c = cekler.get(id) ?? [...cekler.values()].find((x) => x.kendiCekimiz && x.cekNo === o.cekNo && x.tutar === o.satir.cikis);
    if (c && c.tutar === o.satir.cikis) {
      o.satir.islemTuru = 'cek-odeme';
      o.satir.cekId = c.id;
      c.durum = 'odendi';
      eslesme.cek++;
    } else uyarilar.push(`Banka ${o.satir.tarih} çek ödemesi (portföy ${o.portfoyNo}) çek kaydıyla eşleşmedi; diğer çıkış olarak alındı.`);
  }

  /* ---------------- Kasa ---------------- */
  /** Kasadan tahsil/ödeme satırına bağlanmış çekler (bir çek bir kez bağlanır). */
  const kasayaBaglananCekler = new Set<string>();
  const kasalar: Kasa[] = [];
  const kasaHareketleri: KasaHareket[] = [];
  const kasaKoda = new Map(state.kasalar.map((k) => [k.kod, k]));
  girdi.kasa.kasalar.forEach((z, ki) => {
    const mevcut = kasaKoda.get(z.kod);
    const kasaId = mevcut?.id ?? `zk_${kodSlug(z.kod)}`;
    kasalar.push({
      ...(mevcut ?? { id: kasaId, paraBirimi: 'TRY', varsayilan: !state.kasalar.length && ki === 0, aktif: true, olusturma: bugun }),
      kod: z.kod,
      ad: mevcut?.ad ?? z.ad,
    } as Kasa);
    // Kalemler önce türüne göre ayrılır; cari eşleştirmesi iki geçişte (adı tutan, sonra yalnızca tarih + tutar).
    const satirlar = z.kalemler
      .filter((k) => {
        if (yilda(k.tarih)) return true;
        yilDisi++;
        return false;
      })
      .map((k) => {
        const id = `zkh_${kodSlug(z.kod)}_${k.tarih}_${k.sira}`;
        const giris = k.yon === 'giris';
        const satir: KasaHareket = {
          id,
          kasaId,
          tarih: k.tarih,
          belgeNo: '-',
          islemTuru: giris ? 'diger-giris' : 'diger-cikis',
          aciklama: k.metin,
          giris: giris ? k.tutar : 0,
          cikis: giris ? 0 : k.tutar,
          islemId: id,
        };
        return { k, satir, cozum: zirveKasaKalemCoz(k.metin), bitti: false };
      });
    const anahtar = (x: (typeof satirlar)[number]) => `${x.k.tarih}|${x.k.tutar}|${x.k.yon}`;
    const bagla = (x: (typeof satirlar)[number], tur: KasaIslemTuru, ek: Partial<KasaHareket>) => {
      Object.assign(x.satir, { islemTuru: tur, ...ek });
      x.bitti = true;
    };
    for (const x of satirlar) {
      const { cozum, k } = x;
      if (cozum.devir && k.yon === 'giris') bagla(x, 'devir', { aciklama: '2025 yılından devir' });
      else if (cozum.perakendeEvrakNo && k.yon === 'giris') {
        const adaylar = perakendeNo.get(cozum.perakendeEvrakNo) ?? [];
        const a = adaylar.find((y) => y.startsWith(k.tarih)) ?? adaylar[0];
        let p = a ? perakende.get(a) : undefined;
        if (!p) {
          // Stok raporu yoksa fatura kasa tutarıyla tek satır olarak açılır.
          const islemId = `zpf_${k.tarih}_${cozum.perakendeEvrakNo}`;
          p = {
            fatura: {
              id: islemId,
              islemId,
              tur: 'perakende-satis-faturasi',
              tarih: k.tarih,
              belgeNo: cozum.perakendeEvrakNo,
              aciklama: 'Zirve perakende faturası',
              satirlar: [],
              toplam: faturaHesapla({ tur: 'perakende-satis-faturasi', satirlar: [] }),
            },
            satirlar: [],
            stok: [],
          };
          perakende.set(`${k.tarih}|${cozum.perakendeEvrakNo}|s`, p);
          uyarilar.push(`Kasa ${k.tarih}: ${cozum.perakendeEvrakNo} nolu perakende fatura stok raporunda yok; kasa tutarıyla açıldı.`);
        }
        if (p.fatura.kasaId) uyarilar.push(`Kasa ${k.tarih}: ${cozum.perakendeEvrakNo} nolu perakende faturanın ikinci tahsilatı.`);
        p.fatura.kasaId = kasaId;
        p.fatura.odemeTipi = 'pesin';
        p.tahsilat = (p.tahsilat ?? 0) + k.tutar;
        bagla(x, 'perakende-satis', { faturaId: p.fatura.id, islemId: p.fatura.islemId, belgeNo: p.fatura.belgeNo });
        eslesme.perakende++;
      } else if (cozum.cek) {
        const giris = k.yon === 'giris';
        const id = `zcek_${giris ? 'm' : 'k'}_${cozum.cek.portfoyNo}`;
        // Aynı portföy no ve tutar önce; yoksa aynı tutarlı, henüz kasaya bağlanmamış, vadesi kasa tarihine en yakın çek.
        const uygun = (y: Cek) =>
          y.kendiCekimiz === !giris && y.tutar === k.tutar && !kasayaBaglananCekler.has(y.id) && ['portfoy', 'verildi', 'tahsil', 'odendi'].includes(y.durum);
        let c = cekler.get(id);
        if (!c || !uygun(c)) {
          const gun = (t: string) => Date.parse(t) / 864e5;
          c = [...cekler.values()]
            .filter(uygun)
            .sort((a, b) => Math.abs(gun(a.vadeTarihi) - gun(k.tarih)) - Math.abs(gun(b.vadeTarihi) - gun(k.tarih)))[0];
        }
        if (c) {
          kasayaBaglananCekler.add(c.id);
          c.durum = giris ? 'tahsil' : 'odendi';
          if (cozum.cek.cekNo && (c.cekNo === cozum.cek.portfoyNo || !c.cekNo)) c.cekNo = cozum.cek.cekNo;
          bagla(x, giris ? 'cek-tahsilat' : 'cek-odeme', { cekId: c.id });
          eslesme.cek++;
        } else uyarilar.push(`Kasa ${k.tarih}: portföy ${cozum.cek.portfoyNo} çeki (${k.tutar / 100}) çek kayıtlarıyla eşleşmedi; diğer ${giris ? 'giriş' : 'çıkış'} olarak alındı.`);
      }
    }
    // 1. geçiş: adı tutan cari fişi.
    for (const x of satirlar) {
      if (x.bitti) continue;
      const h = kasaHavuzu.al(anahtar(x), x.cozum.ad ?? x.cozum.aciklama, true);
      if (h) {
        bagla(x, x.k.yon === 'giris' ? 'cari-tahsilat' : 'cari-odeme', { cariId: h.cariId, islemId: h.islemId });
        eslesme.kasaCari++;
      }
    }
    // 2. geçiş: kasa ↔ banka transferi.
    for (const x of satirlar) {
      if (x.bitti) continue;
      const l = transferHavuzu.get(anahtar(x));
      const b = l?.shift();
      if (!b) continue;
      const islemId = `ztr_${x.satir.id.slice(4)}`;
      const yatirma = x.k.yon === 'cikis';
      bagla(x, yatirma ? 'bankaya-yatirilan' : 'bankadan-cekilen', { bankaHesapId: b.bankaHesapId, islemId });
      Object.assign(b, { islemTuru: (yatirma ? 'para-yatirma' : 'para-cekme') as BankaIslemTuru, kasaId, islemId });
      eslesme.transfer++;
    }
    // 3. geçiş: tarih + tutar tutan cari fişi.
    for (const x of satirlar) {
      if (x.bitti) continue;
      const h = kasaHavuzu.al(anahtar(x), undefined, false);
      if (h) {
        bagla(x, x.k.yon === 'giris' ? 'cari-tahsilat' : 'cari-odeme', { cariId: h.cariId, islemId: h.islemId });
        eslesme.kasaCari++;
      }
    }
    // 4. geçiş: ekstrede olmayan (kapanmış) cari, adı Cari Hesap Listesi'nden.
    for (const x of satirlar) {
      if (x.bitti) continue;
      const kod = kapaliCariKodu(x.cozum.ad) ?? kapaliCariKodu(x.cozum.aciklama);
      if (!kod) continue;
      const giris = x.k.yon === 'giris';
      const islemId = kapaliHareket(kod, {
        tarih: x.k.tarih,
        kk: giris ? 'TF' : 'OF',
        evrakNo: `K${x.k.sira}`,
        islemTuru: giris ? 'tahsilat' : 'odeme',
        borc: giris ? 0 : x.k.tutar,
        alacak: giris ? x.k.tutar : 0,
        aciklama: `Kasa · ${x.k.metin}`,
      });
      bagla(x, giris ? 'cari-tahsilat' : 'cari-odeme', { cariId: cariIdleri.get(kod), islemId });
      eslesme.kasaCari++;
    }
    let bakiye = 0;
    for (const x of satirlar) {
      if (!x.bitti) eslesme.diger++;
      bakiye += x.satir.giris - x.satir.cikis;
      kasaHareketleri.push(x.satir);
    }
    const sonGun = z.gunler[z.gunler.length - 1];
    hesapKontrolleri.push({ tur: 'kasa', kod: z.kod, ad: z.ad, hareket: satirlar.length, zirve: sonGun?.sonraki ?? 0, aktarilan: bakiye, tamam: bakiye === (sonGun?.sonraki ?? 0) });
  });
  if (kasaHavuzu.kalan) uyarilar.push(`${kasaHavuzu.kalan} cari tahsilat/ödeme fişinin kasada karşılığı bulunamadı (yalnızca cariye yazıldı).`);
  if (bankaHavuzu.kalan) uyarilar.push(`${bankaHavuzu.kalan} cari havalesinin bankada karşılığı bulunamadı (yalnızca cariye yazıldı).`);
  for (const b of bankaHareketleri) if (b.islemTuru === 'diger-giris' || b.islemTuru === 'diger-cikis') eslesme.diger++;

  /* ---------------- Perakende faturaları tamamla ---------------- */
  for (const p of perakende.values()) {
    const tahsilat = p.tahsilat;
    const satirlar = p.satirlar.length
      ? p.satirlar
      : [{ aciklama: 'Perakende satış', miktar: 1, birim: 'Adet', birimFiyat: tahsilat ?? 0, iskontoOrani: 0, kdvOrani: 0 }];
    // Kasa tahsilatı esas: stok tutarlarından farklıysa fark satırı (kasa bakiyesi Zirve ile aynı kalır).
    p.fatura.satirlar = tahsilat !== undefined ? farkSatiri(p.fatura.tur, satirlar, tahsilat) : satirlar;
    p.fatura.toplam = faturaHesapla(p.fatura);
    faturalar.push(p.fatura);
  }

  /* ---------------- Sonuç ---------------- */
  const faturaIdleri = new Set(faturalar.map((f) => f.id));
  const faturaOdemeleri = [...odemeler.values()].filter((o) => faturaIdleri.has(o.faturaId));
  const odenen = new Map(faturaOdemeleri.map((o) => [o.faturaId, o.tutar]));
  const acikFatura = faturalar.filter((f) => f.odemeTipi && f.odemeTipi !== 'pesin' && (odenen.get(f.id) ?? 0) < f.toplam.cariTutar).length;

  const kapaliCariler: ZirveKapaliCari[] = [...kapali.values()].map((k) => ({
    kod: k.kod,
    ad: cariAdlari.get(k.kod) ?? k.kod,
    hareket: k.hareket,
    bakiye: k.bakiye,
    duzeltildi: false,
  }));
  // Ekstrede olmayan cari Zirve'de sıfır bakiyelidir: istenirse fark dekontla kapatılır.
  if (secenekler.kapaliSifirla)
    for (const c of kapaliCariler) {
      const k = kapali.get(c.kod)!;
      if (!c.bakiye) continue;
      const borclu = c.bakiye > 0;
      kapaliHareket(c.kod, {
        tarih: k.sonTarih,
        kk: 'ZD',
        evrakNo: '',
        islemTuru: borclu ? 'alacak-dekontu' : 'borc-dekontu',
        borc: borclu ? 0 : -c.bakiye,
        alacak: borclu ? c.bakiye : 0,
        aciklama: "Zirve kapanış farkı: cari Zirve'de sıfır bakiyeli; raporlarda olmayan devir/dekont/çek kayıtlarının farkı kapatıldı",
      });
      c.duzeltildi = true;
    }
  const kodlar = [...kodlarSet];
  const yenile = { kasa: true, banka: true, stok: true, cek: true };
  const yenilenecek =
    state.hareketler.filter((h) => kodlarSet.has(zirveKodu(h.islemId) ?? '')).length +
    state.kasaHareketleri.filter((h) => h.id.startsWith('zkh_')).length +
    state.bankaHareketleri.filter((h) => h.id.startsWith('zbh_')).length +
    state.stokHareketleri.filter((h) => h.id.startsWith('zsh_')).length;
  if (yilDisi) uyarilar.push(`${yilDisi} hareket ${yil} dışında olduğu için aktarılmadı (o yılı seçip tekrar aktarın).`);

  return {
    paket: {
      kodlar,
      cariler,
      stoklar: [...stoklar.values()],
      hareketler,
      faturalar,
      cekler: [...cekler.values()],
      faturaOdemeleri,
      kasalar,
      kasaHareketleri,
      bankaHesaplari,
      bankaHareketleri,
      stokHareketleri,
      yenile,
    },
    yeniCari,
    guncellenenCari,
    yeniStok: [...stoklar.keys()].filter((k) => !stokKodaGore.has(k)).length,
    hareketSayisi: hareketler.length,
    faturaSayisi: faturalar.length,
    devirSayisi,
    cekSayisi: cekler.size,
    acikFatura,
    kasaHareketi: kasaHareketleri.length,
    bankaHareketi: bankaHareketleri.length,
    stokHareketi: stokHareketleri.length,
    perakendeFatura: perakende.size,
    yilDisi,
    yenilenecek,
    kontroller,
    hesapKontrolleri,
    kapaliCariler,
    eslesme,
    uyarilar,
  };
}

/** Paketi depoya uygular: önceki Zirve kayıtları çıkarılır, yenileri eklenir (saf fonksiyon). */
export function zirvePaketiUygula(state: State, p: ZirvePaket): State {
  const kodlar = new Set(p.kodlar);
  const y = p.yenile ?? { kasa: false, banka: false, stok: false };
  const eski = (islemId?: string) => kodlar.has(zirveKodu(islemId) ?? '');
  const perakendeEski = (id: string) => (y.kasa || y.stok) && (id.startsWith('zpf_') || id.startsWith('zpif_'));
  const eskiFaturalar = new Set(state.faturalar.filter((f) => eski(f.islemId) || perakendeEski(f.id)).map((f) => f.id));
  const yeniFaturalar = new Set(p.faturalar.map((f) => f.id));
  const yeniCekler = new Set(p.cekler.map((c) => c.id));
  const yenile = <T extends { id: string }>(eskiler: T[], yeniler: T[] | undefined) => {
    const m = new Map(eskiler.map((x) => [x.id, x]));
    for (const x of yeniler ?? []) m.set(x.id, x);
    return [...m.values()];
  };
  const tekil = <T extends { id: string }>(l: T[]) => [...new Map(l.map((x) => [x.id, x])).values()];
  return {
    ...state,
    cariler: yenile(state.cariler, p.cariler),
    stoklar: yenile(state.stoklar, p.stoklar),
    kasalar: yenile(state.kasalar, p.kasalar),
    bankaHesaplari: yenile(state.bankaHesaplari, p.bankaHesaplari),
    hareketler: tekil([...state.hareketler.filter((h) => !eski(h.islemId)), ...p.hareketler]),
    faturalar: tekil([...state.faturalar.filter((f) => !eskiFaturalar.has(f.id) && !yeniFaturalar.has(f.id)), ...p.faturalar]),
    faturaOdemeleri: [...state.faturaOdemeleri.filter((o) => !(o.kullanici === ZIRVE_KULLANICI && eskiFaturalar.has(o.faturaId))), ...p.faturaOdemeleri],
    cekler: tekil([
      ...state.cekler.filter((c) => !yeniCekler.has(c.id) && !(c.id.startsWith('zcek_') && (eski(c.girisIslemId) || eski(c.cikisIslemId) || y.cek))),
      ...p.cekler,
    ]),
    kasaHareketleri: tekil([...state.kasaHareketleri.filter((h) => !(y.kasa && h.id.startsWith('zkh_'))), ...(p.kasaHareketleri ?? [])]),
    bankaHareketleri: tekil([...state.bankaHareketleri.filter((h) => !(y.banka && h.id.startsWith('zbh_'))), ...(p.bankaHareketleri ?? [])]),
    stokHareketleri: tekil([...state.stokHareketleri.filter((h) => !(y.stok && h.id.startsWith('zsh_'))), ...(p.stokHareketleri ?? [])]),
  };
}
