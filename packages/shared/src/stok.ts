/**
 * Stok modülü tipleri ve hesapları.
 * Tutarlar kuruş cinsinden tam sayıdır; miktarlar ondalıklı olabilir (2,5 kg).
 *
 * Maliyet yöntemi: hareketli ağırlıklı ortalama.
 * - Alış, müstahsil, devir girişleri belge (net, KDV hariç) tutarıyla stok değerine eklenir.
 * - Alış iadesi belge tutarıyla düşülür (tedarikçiye iade edilen değer).
 * - Satış, fire çıkışları ve satış iadesi / sayım fazlası girişleri o anki ortalama maliyetle değerlenir.
 * Hizmet kartları miktar takibine girmez (stok hareketi oluşmaz).
 *
 * Eksi stok: kalan sıfırın altına inerse eksi miktar o anki ortalama maliyetle (hiç giriş olmadıysa yedek
 * maliyetle) eksi değer alır; toplam stok değerinden düşülür. Eksideyken gelen alış, eksi miktarı alış fiyatıyla
 * kapatır; ortalama ile alış fiyatı arasındaki fark satılan malın maliyetine eklenir.
 */
import type { FaturaTuru } from './cari.js';

export const STOK_TURLERI = ['ticari-mal', 'mamul', 'hammadde', 'hizmet'] as const;
export type StokTur = (typeof STOK_TURLERI)[number];

export const STOK_TUR_ETIKET: Record<StokTur, string> = {
  'ticari-mal': 'Ticari mal',
  mamul: 'Mamul',
  hammadde: 'Hammadde',
  hizmet: 'Hizmet',
};

/** TDHP stok hesabı (hizmet stok hesabına girmez). */
export const STOK_TDHP: Record<StokTur, string | null> = {
  'ticari-mal': '153',
  mamul: '152',
  hammadde: '150',
  hizmet: null,
};

/** Yeni stok kodu öneki (örn. STK-0001, HZM-0001). */
export const STOK_KOD_ONEK: Record<StokTur, string> = {
  'ticari-mal': 'STK',
  mamul: 'MML',
  hammadde: 'HMD',
  hizmet: 'HZM',
};

export interface StokKart {
  id: string;
  kod: string;
  ad: string;
  tur: StokTur;
  /** Ölçü birimi (Adet, Kg, Lt…). */
  birim: string;
  /** Yüzde. */
  kdvOrani: number;
  /** Liste alış fiyatı (kuruş, KDV hariç). */
  alisFiyati: number;
  /** Liste satış fiyatı (kuruş, KDV hariç). */
  satisFiyati: number;
  barkod?: string;
  grup?: string;
  /** Kalan miktar bunun altına inince kritik sayılır. */
  kritikSeviye?: number;
  aciklama?: string;
  aktif: boolean;
  olusturma: string;
}

export type StokHareketTuru = 'devir' | 'alis' | 'satis' | 'satis-iade' | 'alis-iade' | 'mustahsil' | 'sayim-fazlasi' | 'fire';
export type StokYon = 'giris' | 'cikis';

export const STOK_HAREKET_YON: Record<StokHareketTuru, StokYon> = {
  devir: 'giris',
  alis: 'giris',
  mustahsil: 'giris',
  'satis-iade': 'giris',
  'sayim-fazlasi': 'giris',
  satis: 'cikis',
  'alis-iade': 'cikis',
  fire: 'cikis',
};

export const STOK_HAREKET_ETIKET: Record<StokHareketTuru, string> = {
  devir: 'Devir / açılış',
  alis: 'Alış',
  mustahsil: 'Müstahsil alımı',
  'satis-iade': 'Satış iadesi',
  'sayim-fazlasi': 'Sayım fazlası',
  satis: 'Satış',
  'alis-iade': 'Alış iadesi',
  fire: 'Fire / sayım eksiği',
};

/** Fatura türünden doğan stok hareketi. */
export const FATURA_STOK_HAREKET: Record<FaturaTuru, StokHareketTuru> = {
  'satis-faturasi': 'satis',
  'alis-faturasi': 'alis',
  'satis-iade-faturasi': 'satis-iade',
  'alis-iade-faturasi': 'alis-iade',
  'mustahsil-makbuzu': 'mustahsil',
  'perakende-satis-faturasi': 'satis',
  'perakende-satis-iade-faturasi': 'satis-iade',
};

/** Faturada stok seçilince satıra gelen liste fiyatı: satış tarafında satış, alış tarafında alış fiyatı. */
export const faturaListeFiyati = (tur: FaturaTuru, s: Pick<StokKart, 'alisFiyati' | 'satisFiyati'>) =>
  FATURA_STOK_HAREKET[tur] === 'satis' || FATURA_STOK_HAREKET[tur] === 'satis-iade' ? s.satisFiyati : s.alisFiyati;

export interface StokHareket {
  id: string;
  stokId: string;
  tarih: string;
  belgeNo: string;
  hareketTuru: StokHareketTuru;
  /** Her zaman pozitif; yönü hareket türünden gelir. */
  miktar: number;
  /** Belge birim fiyatı (kuruş, iskonto sonrası, KDV hariç). */
  birimFiyat: number;
  /** Belge net tutarı (kuruş, KDV hariç). Sayım/fire satırlarında 0 olabilir. */
  tutar: number;
  /** Faturadan doğan hareketlerde cari kart. */
  cariId?: string;
  /** Faturanın cari hareketiyle ortak işlem kimliği. */
  islemId: string;
  aciklama: string;
}

/** Stok düzeltme fişi (sayım fazlası / fire) veya açılış girişi. */
export interface StokDuzeltmeGirisi {
  stokId: string;
  tur: 'sayim-fazlasi' | 'fire' | 'devir';
  tarih: string;
  belgeNo: string;
  miktar: number;
  /** Yalnızca devirde: birim maliyet (kuruş). */
  birimMaliyet?: number;
  aciklama: string;
}

export interface StokKartGirisi {
  kod: string;
  ad: string;
  tur: StokTur;
  birim: string;
  kdvOrani: number;
  alisFiyati: number;
  satisFiyati: number;
  barkod?: string;
  grup?: string;
  kritikSeviye?: number;
  aciklama?: string;
  /** Yeni kartta açılış miktarı ve birim maliyeti. */
  acilisMiktari?: number;
  acilisMaliyeti?: number;
  acilisTarihi?: string;
}

/** Miktarları kayan nokta hatasından arındırır (en çok 3 ondalık). */
export const miktarYuvarla = (m: number) => Math.round(m * 1000) / 1000;

export function formatMiktar(m: number) {
  return new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 3 }).format(m);
}

export interface StokYuruyenSatir extends StokHareket {
  giris: number;
  cikis: number;
  /** Hareket sonrası kalan miktar. */
  kalan: number;
  /** Hareketin stok değerine etkisi (maliyet, kuruş; çıkışta negatif). */
  maliyetEtkisi: number;
  /** Hareket sonrası ortalama birim maliyet (kuruş). */
  ortalamaMaliyet: number;
  /** Hareket sonrası stok değeri (kuruş). */
  deger: number;
}

export interface StokOzet {
  girisMiktar: number;
  cikisMiktar: number;
  kalan: number;
  /** Belge tutarı toplamları (KDV hariç). */
  alisTutari: number;
  satisTutari: number;
  /** Satış iadeleri (belge tutarı) ve alış iadeleri. */
  satisIadeTutari: number;
  alisIadeTutari: number;
  /** Net satışların maliyeti (satılan malın maliyeti − iade edilen malın maliyeti). */
  satilanMaliyet: number;
  ortalamaMaliyet: number;
  /** Kalan stok değeri (maliyetle). */
  deger: number;
  /** Net satış − satılan malın maliyeti. */
  brutKar: number;
}

/** Raporda elle girilen birim fiyat (Genel Durum → Stok durumu). Kimlik stok kartının kimliğidir. */
export interface StokRaporFiyati {
  /** Stok kartı kimliği. */
  id: string;
  /** Birim fiyat (kuruş, KDV hariç). */
  birimFiyat: number;
  kullanici?: string;
  zaman: string;
}

/** Giriş hareketleri (alış, müstahsil, devir) belge tutarıyla değerlenir. */
const belgeliGiris = (t: StokHareketTuru) => t === 'devir' || t === 'alis' || t === 'mustahsil';

/**
 * Bir stok kartının hareketlerini tarih sırasıyla işler; yürüyen kalan, ortalama maliyet ve değer üretir.
 * Aynı gündeki girişler çıkışlardan önce işlenir.
 * `yedekMaliyet`: hiç belgeli giriş yokken eksiye düşen stokun birim maliyeti (ör. kartın alış fiyatı).
 */
export function stokYuruyen(hareketler: StokHareket[], yedekMaliyet = 0): { satirlar: StokYuruyenSatir[]; ozet: StokOzet } {
  const sirali = [...hareketler].sort(
    (a, b) => a.tarih.localeCompare(b.tarih) || (STOK_HAREKET_YON[a.hareketTuru] === 'giris' ? 0 : 1) - (STOK_HAREKET_YON[b.hareketTuru] === 'giris' ? 0 : 1),
  );
  // Henüz ortalama oluşmadan eksiye düşen stok için: tüm belgeli girişlerin ortalaması, yoksa yedek maliyet.
  let gm = 0;
  let gt = 0;
  for (const h of hareketler) {
    if (belgeliGiris(h.hareketTuru) && h.miktar > 0 && h.tutar > 0) {
      gm += h.miktar;
      gt += h.tutar;
    }
  }
  const genelOrt = gm > 0 ? gt / gm : Math.max(0, yedekMaliyet);
  let kalan = 0;
  let deger = 0;
  /** Stok sıfırlandıktan sonra gelen iade/sayım girişleri son bilinen ortalama maliyetle değerlenir. */
  let sonOrt = 0;
  const o: StokOzet = { girisMiktar: 0, cikisMiktar: 0, kalan: 0, alisTutari: 0, satisTutari: 0, satisIadeTutari: 0, alisIadeTutari: 0, satilanMaliyet: 0, ortalamaMaliyet: 0, deger: 0, brutKar: 0 };
  const satirlar = sirali.map((h): StokYuruyenSatir => {
    const yon = STOK_HAREKET_YON[h.hareketTuru];
    const ort = kalan > 0 ? deger / kalan : kalan < 0 && deger ? deger / kalan : sonOrt || genelOrt;
    const sonra = miktarYuvarla(kalan + (yon === 'giris' ? h.miktar : -h.miktar));
    let etki: number;
    /** Eksideyken alışta: eksi miktarın alış fiyatıyla kapanmasından doğan maliyet farkı. */
    let maliyetFarki = 0;
    switch (h.hareketTuru) {
      case 'devir':
      case 'alis':
      case 'mustahsil':
        if (kalan >= 0) etki = h.tutar;
        else {
          const birim = h.miktar > 0 ? h.tutar / h.miktar : ort;
          etki = Math.round(sonra * birim) - deger;
          maliyetFarki = h.tutar - etki;
        }
        break;
      case 'alis-iade':
        etki = sonra >= 0 ? -Math.min(h.tutar, Math.max(deger, 0)) : Math.round(sonra * ort) - deger;
        break;
      case 'satis-iade':
      case 'sayim-fazlasi':
        etki = Math.round(h.miktar * ort);
        break;
      default:
        // Satış / fire: kalan miktarın tamamı çıkarsa değerin tamamı çıkar (yuvarlama artığı kalmasın);
        // kalanı aşan miktar eksi stok olur ve ortalama maliyetle eksi değer alır.
        if (sonra < 0) etki = Math.round(sonra * ort) - deger;
        else etki = -(h.miktar >= kalan ? Math.max(deger, 0) : Math.round(h.miktar * ort));
    }
    kalan = sonra;
    deger = deger + etki || 0;
    if (kalan === 0) deger = 0;
    if (kalan > 0) sonOrt = deger / kalan;
    if (yon === 'giris') o.girisMiktar += h.miktar;
    else o.cikisMiktar += h.miktar;
    if (h.hareketTuru === 'alis' || h.hareketTuru === 'mustahsil') o.alisTutari += h.tutar;
    if (h.hareketTuru === 'satis') {
      o.satisTutari += h.tutar;
      o.satilanMaliyet -= etki;
    }
    if (h.hareketTuru === 'satis-iade') {
      o.satisIadeTutari += h.tutar;
      o.satilanMaliyet -= etki;
    }
    if (h.hareketTuru === 'alis-iade') o.alisIadeTutari += h.tutar;
    o.satilanMaliyet += maliyetFarki;
    return {
      ...h,
      giris: yon === 'giris' ? h.miktar : 0,
      cikis: yon === 'cikis' ? h.miktar : 0,
      kalan,
      maliyetEtkisi: etki,
      ortalamaMaliyet: kalan !== 0 ? Math.round(deger / kalan) : 0,
      deger,
    };
  });
  o.girisMiktar = miktarYuvarla(o.girisMiktar);
  o.cikisMiktar = miktarYuvarla(o.cikisMiktar);
  o.kalan = kalan;
  o.deger = deger;
  o.ortalamaMaliyet = kalan !== 0 ? Math.round(deger / kalan) : 0;
  o.brutKar = o.satisTutari - o.satisIadeTutari - o.satilanMaliyet;
  return { satirlar, ozet: o };
}
