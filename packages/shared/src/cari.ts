/**
 * Cari hesap modülü tipleri (web ve ileride api ortak kullanır).
 * Tutarlar kuruş cinsinden tam sayıdır. Tarihler ISO `YYYY-MM-DD`.
 *
 * Yön kuralı (cari ekstresi, firmamız açısından):
 * - BORÇ  → cari bize borçlanır (alacağımız artar / borcumuz azalır)
 * - ALACAK → cari alacaklanır (borcumuz artar / alacağımız azalır)
 * Bakiye = Σborç − Σalacak. Pozitif: cari borçlu (B), negatif: cari alacaklı (A).
 */

/** Varsayılan cari kod türleri (Ayarlar'dan yenileri eklenebilir; bkz. `CariTurTanim`). */
export const CARI_TURLERI = ['musteri', 'tedarikci', 'personel', 'arac', 'fason', 'gider', 'gelir', 'sube'] as const;
export type VarsayilanCariTur = (typeof CARI_TURLERI)[number];
/** Cari türü kodu: varsayılanlardan biri ya da Ayarlar'da eklenen bir tür (örn. `bayi`). */
export type CariTur = string;

/** Varsayılan türlerin adları (eklenen türlerin adı `CariTurTanim.ad`'dadır). */
export const CARI_TUR_ETIKET: Record<VarsayilanCariTur, string> = {
  musteri: 'Müşteri',
  tedarikci: 'Tedarikçi',
  personel: 'Personel',
  arac: 'Araç',
  fason: 'Fason',
  gider: 'Gider',
  gelir: 'Gelir',
  sube: 'Şube',
};

/** Varsayılan türlerde yeni cari kodu öneki (örn. MUS-0001). */
export const CARI_KOD_ONEK: Record<VarsayilanCariTur, string> = {
  musteri: 'MUS',
  tedarikci: 'TED',
  personel: 'PER',
  arac: 'ARC',
  fason: 'FSN',
  gider: 'GID',
  gelir: 'GEL',
  sube: 'SUB',
};

/**
 * Ayarlar'da yönetilen cari türü. `kod` kartlarda saklanır ve değişmez; ad ve önek değiştirilebilir.
 * Kullanımda olan bir tür kaldırılınca silinmez, `pasif` olur: yeni kartta seçilemez ama mevcut kartlar türünü korur.
 */
export interface CariTurTanim {
  kod: CariTur;
  ad: string;
  /** Yeni cari kodu öneki (2-5 büyük harf/rakam). */
  onek: string;
  pasif?: boolean;
}

/** Kaldırılamayan türler (Zirve aktarımı ve yeni kart varsayılanı bunları kullanır); adları değiştirilebilir. */
export const SABIT_CARI_TURLERI: readonly CariTur[] = ['musteri', 'tedarikci'];

export const VARSAYILAN_CARI_TUR_TANIMLARI: CariTurTanim[] = CARI_TURLERI.map((kod) => ({ kod, ad: CARI_TUR_ETIKET[kod], onek: CARI_KOD_ONEK[kod] }));

const varsayilanMi = (kod: string): kod is VarsayilanCariTur => (CARI_TURLERI as readonly string[]).includes(kod);

/** Türün görünen adı; listede yoksa varsayılan ad ya da kodun kendisi. */
export function cariTurEtiketi(tanimlar: readonly CariTurTanim[], kod: CariTur): string {
  return tanimlar.find((t) => t.kod === kod)?.ad ?? (varsayilanMi(kod) ? CARI_TUR_ETIKET[kod] : kod);
}

/** Türün cari kodu öneki; listede yoksa varsayılan önek ya da koddan üretilen. */
export function cariTurOneki(tanimlar: readonly CariTurTanim[], kod: CariTur): string {
  return tanimlar.find((t) => t.kod === kod)?.onek ?? (varsayilanMi(kod) ? CARI_KOD_ONEK[kod] : onekOner(kod));
}

const TR_HARF: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', i: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };
const sade = (ad: string) =>
  ad
    .toLocaleLowerCase('tr-TR')
    .replace(/[çğıiöşüâîû]/g, (h) => TR_HARF[h] ?? h)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

/** Addan önek önerisi (örn. "Bayi" → BAY). */
export function onekOner(ad: string): string {
  return sade(ad).replace(/-/g, '').slice(0, 3).toUpperCase() || 'CAR';
}

/** Yeni tür için benzersiz kod (örn. "Bayi" → `bayi`, varsa `bayi-2`). */
export function cariTurKoduOlustur(ad: string, mevcut: readonly CariTurTanim[]): CariTur {
  const kok = sade(ad) || 'tur';
  let kod = kok;
  for (let i = 2; mevcut.some((t) => t.kod === kod) || varsayilanMi(kod); i++) kod = `${kok}-${i}`;
  return kod;
}

/** Tür listesini doğrular; sorun varsa Türkçe hata metni döner. */
export function cariTurleriHatasi(tanimlar: readonly CariTurTanim[]): string | undefined {
  if (!tanimlar.some((t) => !t.pasif)) return 'En az bir cari türü kullanımda olmalı.';
  const adlar = new Set<string>();
  const onekler = new Set<string>();
  for (const t of tanimlar) {
    const ad = t.ad.trim().toLocaleLowerCase('tr-TR');
    if (!ad) return 'Tür adı boş olamaz.';
    if (ad.length > 30) return 'Tür adı en fazla 30 karakter olabilir.';
    if (!/^[A-Z0-9]{2,5}$/.test(t.onek)) return `"${t.ad}" için önek 2-5 büyük harf ya da rakam olmalı.`;
    if (adlar.has(ad)) return `"${t.ad}" adında başka bir tür var.`;
    if (onekler.has(t.onek)) return `"${t.onek}" öneki başka bir türde kullanılıyor.`;
    adlar.add(ad);
    onekler.add(t.onek);
  }
  return undefined;
}

export interface CariKart {
  id: string;
  kod: string;
  tur: CariTur;
  /** Kişilerde ad, firmalarda firma ünvanı. */
  ad: string;
  /** Sadece gerçek kişilerde. */
  soyad?: string;
  vergiNo?: string;
  vergiDairesi?: string;
  telefon?: string;
  eposta?: string;
  il?: string;
  ilce?: string;
  adres?: string;
  /** Varsayılan vade (gün). */
  vadeGun?: number;
  /** Risk limiti (kuruş). */
  riskLimiti?: number;
  aktif: boolean;
  /** Oluşturma tarihi (ISO). */
  olusturma: string;
}

/** Cari kartından başlatılabilen işlem türleri. */
export type CariIslemTuru =
  | 'devir'
  | 'tahsilat'
  | 'odeme'
  | 'borc-dekontu'
  | 'alacak-dekontu'
  | 'satis-faturasi'
  | 'alis-faturasi'
  | 'satis-iade-faturasi'
  | 'alis-iade-faturasi'
  | 'mustahsil-makbuzu'
  | 'perakende-satis-faturasi'
  | 'perakende-satis-iade-faturasi'
  | 'cek-giris'
  | 'cek-cikis';

export type CariYon = 'borc' | 'alacak';

/** İşlem türünün cari hesaptaki yönü. Dekontlarda karşı kart ters yöne yazılır. */
export const CARI_ISLEM_YON: Record<CariIslemTuru, CariYon> = {
  devir: 'borc',
  tahsilat: 'alacak',
  odeme: 'borc',
  'borc-dekontu': 'borc',
  'alacak-dekontu': 'alacak',
  'satis-faturasi': 'borc',
  'alis-faturasi': 'alacak',
  'satis-iade-faturasi': 'alacak',
  'alis-iade-faturasi': 'borc',
  'mustahsil-makbuzu': 'alacak',
  'perakende-satis-faturasi': 'borc',
  'perakende-satis-iade-faturasi': 'alacak',
  'cek-giris': 'alacak',
  'cek-cikis': 'borc',
};

export const CARI_ISLEM_ETIKET: Record<CariIslemTuru, string> = {
  devir: 'Açılış Fişi / Devir',
  tahsilat: 'Tahsilat Fişi',
  odeme: 'Ödeme Fişi',
  'borc-dekontu': 'Borç Dekontu',
  'alacak-dekontu': 'Alacak Dekontu',
  'satis-faturasi': 'Satış Faturası',
  'alis-faturasi': 'Alış Faturası',
  'satis-iade-faturasi': 'Satış İade Faturası',
  'alis-iade-faturasi': 'Alış İade Faturası',
  'mustahsil-makbuzu': 'Müstahsil Makbuzu',
  'perakende-satis-faturasi': 'Perakende Satış Faturası',
  'perakende-satis-iade-faturasi': 'Perakende Satış İade Faturası',
  'cek-giris': 'Çek Girişi',
  'cek-cikis': 'Çek Çıkışı',
};

/** Cari ekstresindeki tek satır. */
export interface CariHareket {
  id: string;
  cariId: string;
  tarih: string;
  vadeTarihi?: string;
  belgeNo: string;
  islemTuru: CariIslemTuru;
  aciklama: string;
  /** Kuruş; borç ve alacaktan yalnızca biri sıfırdan büyüktür. */
  borc: number;
  alacak: number;
  /** Dekontlarda karşı cari kart. */
  karsiCariId?: string;
  /** Kredi kartıyla tahsilat/ödemede kullanılan POS hesabı (düzenlemede açıklamadan tahmin edilmesin). */
  posHesapId?: string;
  /** Aynı işlemden doğan satırları bağlar (dekontun iki ayağı, çek, fatura). */
  islemId: string;
}

/* ------------------------------------------------------------------ */
/* İşlem girişleri (form → API gövdesi)                                */
/* ------------------------------------------------------------------ */

/**
 * Aktarılan faturalarda satır toplamını kaynak programın tutarına eşitleyen yuvarlama satırının açıklaması.
 * Bu satırın birim fiyatı eksi olabilir (diğer satırlarda birim fiyat sıfırdan büyük olmalı).
 */
export const YUVARLAMA_FARKI_ACIKLAMA = 'Zirve tutar farkı (yuvarlama)';
export const yuvarlamaSatiriMi = (s: { aciklama: string; miktar: number }) => s.aciklama === YUVARLAMA_FARKI_ACIKLAMA && s.miktar === 1;

export type OdemeSekli = 'nakit' | 'banka' | 'kredi-karti';

export const ODEME_SEKLI_ETIKET: Record<OdemeSekli, string> = {
  nakit: 'Nakit (Kasa)',
  banka: 'Banka (Havale/EFT)',
  'kredi-karti': 'Kredi Kartı',
};

/** Tahsilat veya ödeme fişi. */
export interface TahsilatOdemeGirisi {
  tur: 'tahsilat' | 'odeme';
  cariId: string;
  tarih: string;
  belgeNo: string;
  odemeSekli: OdemeSekli;
  /** Kasa veya banka hesabının kimliği. */
  hesapId: string;
  tutar: number;
  aciklama: string;
}

/**
 * Borç/alacak dekontu. Kural: borç dekontunda karşı (alacak) kart,
 * alacak dekontunda karşı (borç) kart zorunludur; iki ayak aynı tutardadır.
 */
export interface DekontGirisi {
  tur: 'borc-dekontu' | 'alacak-dekontu';
  cariId: string;
  karsiCariId: string;
  tarih: string;
  belgeNo: string;
  tutar: number;
  /** Bu kartın (dekontu başlatan kartın) satırına yazılacak açıklama. */
  aciklama: string;
  /** Karşı kartın satırına yazılacak açıklama; boşsa `aciklama` kullanılır. */
  karsiAciklama?: string;
}

/**
 * Cari açılış fişi: yalnızca bu cari kartına seçilen yönde "devir" satırı yazar
 * (borç → cari bize borçlu, alacak → biz cariye borçluyuz). Karşı kart, kasa veya
 * bankaya yansımaz; gelir-gider ve nakit akışına girmez. Raporlarda devir olarak görünür.
 */
export interface CariAcilisFisiGirisi {
  cariId: string;
  yon: CariYon;
  tarih: string;
  belgeNo: string;
  tutar: number;
  aciklama: string;
}

export type FaturaTuru =
  | 'satis-faturasi'
  | 'alis-faturasi'
  | 'satis-iade-faturasi'
  | 'alis-iade-faturasi'
  | 'perakende-satis-faturasi'
  | 'perakende-satis-iade-faturasi'
  | 'mustahsil-makbuzu';

export const FATURA_TURLERI: FaturaTuru[] = [
  'satis-faturasi',
  'alis-faturasi',
  'satis-iade-faturasi',
  'alis-iade-faturasi',
  'perakende-satis-faturasi',
  'perakende-satis-iade-faturasi',
  'mustahsil-makbuzu',
];

/**
 * Fatura türünün tarafı: satış tarafı (hesaplanan KDV) / alış tarafı (indirilecek KDV)
 * ve iade olup olmadığı. Listelerde net satış/alış toplamı bu tabloyla hesaplanır.
 */
export const FATURA_TARAF: Record<FaturaTuru, { taraf: 'satis' | 'alis'; iade: boolean; perakende: boolean }> = {
  'satis-faturasi': { taraf: 'satis', iade: false, perakende: false },
  'alis-faturasi': { taraf: 'alis', iade: false, perakende: false },
  'satis-iade-faturasi': { taraf: 'satis', iade: true, perakende: false },
  'alis-iade-faturasi': { taraf: 'alis', iade: true, perakende: false },
  'perakende-satis-faturasi': { taraf: 'satis', iade: false, perakende: true },
  'perakende-satis-iade-faturasi': { taraf: 'satis', iade: true, perakende: true },
  'mustahsil-makbuzu': { taraf: 'alis', iade: false, perakende: false },
};

export const faturaIadeMi = (t: FaturaTuru) => FATURA_TARAF[t].iade;
export const faturaPerakendeMi = (t: FaturaTuru) => FATURA_TARAF[t].perakende;

/** Faturanın ödeme şekli (vade takibi için). */
export type FaturaOdemeTipi = 'pesin' | 'vadeli' | 'acik-hesap';

export const FATURA_ODEME_TIPI_ETIKET: Record<FaturaOdemeTipi, string> = {
  pesin: 'Peşin',
  vadeli: 'Vadeli',
  'acik-hesap': 'Açık hesap',
};

export const KDV_ORANLARI = [0, 1, 10, 20] as const;

export interface FaturaSatiri {
  /** Stok kartı seçildiyse kimliği; satır stok hareketi oluşturur (hizmet kartları hariç). */
  stokId?: string;
  aciklama: string;
  /** Miktar (ondalıklı olabilir, örn. 2,5 kg). */
  miktar: number;
  birim: string;
  /** Kuruş. */
  birimFiyat: number;
  /** Yüzde (0-100). */
  iskontoOrani: number;
  /** Yüzde; müstahsil makbuzunda 0. */
  kdvOrani: number;
}

export interface FaturaGirisi {
  tur: FaturaTuru;
  /**
   * Cari kart. Perakende faturalarda isteğe bağlıdır (perakende müşteri);
   * diğer türlerde ve açık hesap (veresiye) perakende satışta zorunludur.
   */
  cariId?: string;
  /** Perakende: cari seçilmediyse alıcının adı (boşsa "Perakende müşteri"). */
  musteriAdi?: string;
  /** Perakende: alıcının TCKN / VKN'si (isteğe bağlı). */
  musteriVergiNo?: string;
  /**
   * Perakende: peşin tahsilatın (iadede peşin ödemenin) yazılacağı kasa.
   * Boşsa açık hesap: tutar yalnızca cari karta yazılır.
   */
  kasaId?: string;
  tarih: string;
  /**
   * Ödeme şekli (vade takibi): peşin, vadeli (vade tarihi zorunlu) ya da açık hesap (vadesiz).
   * İade faturalarında yoktur. Eski kayıtlarda boşsa `faturaOdemeTipi()` açık hesap sayar.
   * Perakendede peşin = `kasaId` dolu.
   */
  odemeTipi?: FaturaOdemeTipi;
  /** Yalnızca vadeli faturalarda anlamlıdır. */
  vadeTarihi?: string;
  belgeNo: string;
  /** İade faturalarında iade edilen faturanın numarası. */
  iadeFaturaNo?: string;
  satirlar: FaturaSatiri[];
  /** Müstahsil makbuzu: gelir vergisi stopaj oranı (%). */
  stopajOrani?: number;
  /** Müstahsil makbuzu: SGK (Bağ-Kur) prim kesintisi oranı (%). */
  sgkKesintiOrani?: number;
  aciklama: string;
}

/** Kaydedilmiş fatura belgesi (satırlar + hesaplanmış toplamlar). */
export interface Fatura extends FaturaGirisi {
  id: string;
  /** Cari, kasa ve stok hareketleriyle ortak işlem kimliği. */
  islemId: string;
  toplam: FaturaToplam;
  /**
   * Yalnızca önceki çalışma yılından devredilen (vadeli / açık hesap, kalanı olan) faturalarda dolu:
   * faturanın kesildiği yıl. Bu kopyalar yeni yılda sadece vade takibinde görünür; hareket, rapor ve
   * fatura listesine girmez.
   */
  devirYili?: number;
}

export interface FaturaSatirToplam {
  brut: number;
  iskonto: number;
  net: number;
  kdv: number;
  toplam: number;
}

export interface FaturaToplam {
  araToplam: number;
  iskontoToplam: number;
  kdvToplam: number;
  /** KDV dahil genel toplam (müstahsilde brüt tutar). */
  genelToplam: number;
  stopaj: number;
  sgkKesinti: number;
  /** Cari hesaba yazılacak tutar. */
  cariTutar: number;
}

/** Satır bazında yuvarlayarak satır toplamını hesaplar (kuruş). */
export function faturaSatirHesapla(s: FaturaSatiri): FaturaSatirToplam {
  const brut = Math.round(s.miktar * s.birimFiyat);
  const iskonto = Math.round((brut * s.iskontoOrani) / 100);
  const net = brut - iskonto;
  const kdv = Math.round((net * s.kdvOrani) / 100);
  return { brut, iskonto, net, kdv, toplam: net + kdv };
}

/** Fatura toplamları; müstahsil makbuzunda stopaj ve SGK kesintisi düşülür. */
export function faturaHesapla(f: Pick<FaturaGirisi, 'tur' | 'satirlar' | 'stopajOrani' | 'sgkKesintiOrani'>): FaturaToplam {
  let araToplam = 0;
  let iskontoToplam = 0;
  let kdvToplam = 0;
  for (const s of f.satirlar) {
    const t = faturaSatirHesapla(f.tur === 'mustahsil-makbuzu' ? { ...s, kdvOrani: 0 } : s);
    araToplam += t.brut;
    iskontoToplam += t.iskonto;
    kdvToplam += t.kdv;
  }
  const genelToplam = araToplam - iskontoToplam + kdvToplam;
  if (f.tur !== 'mustahsil-makbuzu') {
    return { araToplam, iskontoToplam, kdvToplam, genelToplam, stopaj: 0, sgkKesinti: 0, cariTutar: genelToplam };
  }
  const stopaj = Math.round((genelToplam * (f.stopajOrani ?? 0)) / 100);
  const sgkKesinti = Math.round((genelToplam * (f.sgkKesintiOrani ?? 0)) / 100);
  return { araToplam, iskontoToplam, kdvToplam, genelToplam, stopaj, sgkKesinti, cariTutar: genelToplam - stopaj - sgkKesinti };
}

/* ------------------------------------------------------------------ */
/* Çek                                                                 */
/* ------------------------------------------------------------------ */

/** `iade`: verilen kendi çekimiz geri alındı (kapalı). */
export type CekDurum = 'portfoy' | 'ciro' | 'verildi' | 'tahsil' | 'odendi' | 'iade';

export const CEK_DURUM_ETIKET: Record<CekDurum, string> = {
  portfoy: 'Portföyde',
  ciro: 'Ciro edildi',
  verildi: 'Verildi (kendi çekimiz)',
  tahsil: 'Tahsil edildi',
  odendi: 'Ödendi',
  iade: 'İade alındı',
};

export interface Cek {
  id: string;
  cekNo: string;
  banka: string;
  sube?: string;
  hesapNo?: string;
  /** Çeki düzenleyen. */
  kesideci: string;
  vadeTarihi: string;
  tutar: number;
  durum: CekDurum;
  /** Çekin alındığı cari (alınan çeklerde). */
  alinanCariId?: string;
  /** Çekin verildiği / ciro edildiği cari. */
  verilenCariId?: string;
  /** true: firmamızın kendi çeki. */
  kendiCekimiz: boolean;
  /** Çek girişi (alınan çek) işleminin islemId'si; silme/geri yükleme bağlantısı için. */
  girisIslemId?: string;
  /** Çek çıkışı (ciro / kendi çekimiz) işleminin islemId'si. */
  cikisIslemId?: string;
  /**
   * Çekin alındığı (alınan çekte) ya da verildiği (kendi çekimizde) tarih; yalnızca bağlı işlemi olmayan
   * aktarılmış çeklerde dolu (Zirve çek raporundaki giriş tarihi). Tarih itibarıyla raporlar kullanır.
   */
  girisTarihi?: string;
}

/** Çek girişi: cariden çek alınır, portföye girer (cari alacaklanır). */
export interface CekGirisi {
  cariId: string;
  tarih: string;
  belgeNo: string;
  cekNo: string;
  banka: string;
  sube?: string;
  hesapNo?: string;
  kesideci: string;
  vadeTarihi: string;
  tutar: number;
  aciklama: string;
}

/** Çek çıkışı: kendi çekimiz verilir ya da portföydeki çek ciro edilir (cari borçlanır). */
export type CekCikisGirisi =
  | {
      sekil: 'kendi-cekimiz';
      cariId: string;
      tarih: string;
      belgeNo: string;
      cekNo: string;
      banka: string;
      vadeTarihi: string;
      tutar: number;
      aciklama: string;
    }
  | {
      sekil: 'ciro';
      cariId: string;
      tarih: string;
      belgeNo: string;
      cekId: string;
      aciklama: string;
    };

/** Bakiye özetini hesaplar. */
export function cariBakiye(hareketler: Pick<CariHareket, 'borc' | 'alacak'>[]): { borc: number; alacak: number; bakiye: number } {
  let borc = 0;
  let alacak = 0;
  for (const h of hareketler) {
    borc += h.borc;
    alacak += h.alacak;
  }
  return { borc, alacak, bakiye: borc - alacak };
}
