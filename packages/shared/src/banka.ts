/**
 * Banka modülü tipleri. Tutarlar kuruş, tarihler ISO `YYYY-MM-DD`.
 *
 * Banka hareketi yönü (banka hesabı açısından):
 * - GİRİŞ → hesaba para girer (102 Bankalar borçlanır)
 * - ÇIKIŞ → hesaptan para çıkar (102 Bankalar alacaklanır)
 * Bakiye = Σgiriş − Σçıkış. Vadesiz mevduat hesabı eksi bakiye veremez
 * (kredili mevduat kullanımı 300 Banka Kredileri'ne gider, bu modülde yok).
 *
 * Bağlantılar (aynı `islemId` iki tarafa birden yazılır):
 * - Para yatırma  ↔ kasada "Bankaya Yatırılan"   (102 B / 100 A)
 * - Para çekme    ↔ kasada "Bankadan Çekilen"    (100 B / 102 A)
 * - Gelen havale  ↔ cari ekstresinde "Tahsilat Fişi" (102 B / 120 A)
 * - Giden havale  ↔ cari ekstresinde "Ödeme Fişi"    (320 B / 102 A)
 * - Virman: iki banka hesabı arasında (102 B / 102 A), iki satır
 * - Masraf/komisyon: 770 / 653 / 780 B / 102 A
 */

export interface BankaHesabi {
  id: string;
  /** Örn. BNK-01. */
  kod: string;
  banka: string;
  sube?: string;
  hesapNo?: string;
  /** İsteğe bağlı; girildiyse geçerli TR IBAN (dörtlü gruplar halinde saklanır). */
  iban?: string;
  /** Listelerde kısa gösterim, örn. "Garanti BBVA · TR12 0006 2000 …". */
  ad: string;
  paraBirimi: 'TRY';
  /** Varsayılan hesap (işlem formlarında önce seçilir). */
  varsayilan: boolean;
  aktif: boolean;
  aciklama?: string;
  olusturma: string;
}

export type BankaIslemTuru =
  | 'devir'
  | 'para-yatirma'
  | 'para-cekme'
  | 'virman-gelen'
  | 'virman-giden'
  | 'gelen-havale'
  | 'giden-havale'
  | 'masraf'
  /** Kendi çekimizin bankadan ödenmesi (103 Verilen Çekler B / 102 A). */
  | 'cek-odeme'
  /** Cariye bağlı olmayan diğer giriş/çıkış (örn. Zirve'den aktarılan kalemler). */
  | 'diger-giris'
  | 'diger-cikis';

export type BankaYon = 'giris' | 'cikis';

export const BANKA_ISLEM_YON: Record<BankaIslemTuru, BankaYon> = {
  devir: 'giris',
  'para-yatirma': 'giris',
  'para-cekme': 'cikis',
  'virman-gelen': 'giris',
  'virman-giden': 'cikis',
  'gelen-havale': 'giris',
  'giden-havale': 'cikis',
  masraf: 'cikis',
  'cek-odeme': 'cikis',
  'diger-giris': 'giris',
  'diger-cikis': 'cikis',
};

export const BANKA_ISLEM_ETIKET: Record<BankaIslemTuru, string> = {
  devir: 'Açılış Fişi / Devir',
  'para-yatirma': 'Para Yatırma',
  'para-cekme': 'Para Çekme',
  'virman-gelen': 'Gelen Virman',
  'virman-giden': 'Giden Virman',
  'gelen-havale': 'Gelen Havale/EFT',
  'giden-havale': 'Giden Havale/EFT',
  masraf: 'Masraf / Komisyon',
  'cek-odeme': 'Çek Ödemesi',
  'diger-giris': 'Diğer Giriş',
  'diger-cikis': 'Diğer Çıkış',
};

export const BANKA_ISLEM_HESAP: Record<BankaIslemTuru, { borc: string; alacak: string }> = {
  devir: { borc: '102 Bankalar', alacak: '500 Sermaye / devir' },
  'para-yatirma': { borc: '102 Bankalar', alacak: '100 Kasa' },
  'para-cekme': { borc: '100 Kasa', alacak: '102 Bankalar' },
  'virman-gelen': { borc: '102 Bankalar (alan)', alacak: '102 Bankalar (gönderen)' },
  'virman-giden': { borc: '102 Bankalar (alan)', alacak: '102 Bankalar (gönderen)' },
  'gelen-havale': { borc: '102 Bankalar', alacak: '120 Alıcılar' },
  'giden-havale': { borc: '320 Satıcılar', alacak: '102 Bankalar' },
  masraf: { borc: '770 / 653 / 780 Gider', alacak: '102 Bankalar' },
  'cek-odeme': { borc: '103 Verilen Çekler', alacak: '102 Bankalar' },
  'diger-giris': { borc: '102 Bankalar', alacak: '649 Diğer Olağan Gelirler / ilgili hesap' },
  'diger-cikis': { borc: '770 Genel Yönetim Giderleri / ilgili hesap', alacak: '102 Bankalar' },
};

/** Banka masraf ve komisyon türleri ve gider hesapları (TDHP). */
export type BankaMasrafTuru = 'havale-eft' | 'hesap-isletim' | 'komisyon' | 'pos-komisyon' | 'bsmv' | 'faiz' | 'diger';

export const BANKA_MASRAF_TURLERI: BankaMasrafTuru[] = ['havale-eft', 'hesap-isletim', 'komisyon', 'pos-komisyon', 'bsmv', 'faiz', 'diger'];

export const BANKA_MASRAF_ETIKET: Record<BankaMasrafTuru, string> = {
  'havale-eft': 'Havale/EFT ücreti',
  'hesap-isletim': 'Hesap işletim ücreti',
  komisyon: 'Banka komisyonu',
  'pos-komisyon': 'POS komisyonu',
  bsmv: 'BSMV',
  faiz: 'Faiz gideri',
  diger: 'Diğer banka masrafı',
};

export const BANKA_MASRAF_HESAP: Record<BankaMasrafTuru, string> = {
  'havale-eft': '770 Genel Yönetim Giderleri',
  'hesap-isletim': '770 Genel Yönetim Giderleri',
  komisyon: '653 Komisyon Giderleri',
  'pos-komisyon': '653 Komisyon Giderleri',
  bsmv: '770 Genel Yönetim Giderleri',
  faiz: '780 Finansman Giderleri',
  diger: '770 Genel Yönetim Giderleri',
};

/** Banka ve sigorta muameleleri vergisi (BSMV) oranı, %. */
export const BSMV_ORANI = 5;

/** BSMV hesaplanan masraf türleri (faiz ve BSMV'nin kendisi hariç). */
export const BSMV_UYGULANIR: Record<BankaMasrafTuru, boolean> = {
  'havale-eft': true,
  'hesap-isletim': true,
  komisyon: true,
  'pos-komisyon': true,
  bsmv: false,
  faiz: false,
  diger: true,
};

export const bsmvHesapla = (tutar: number, oran = BSMV_ORANI) => Math.round((tutar * oran) / 100);

export interface BankaHareket {
  id: string;
  bankaHesapId: string;
  tarih: string;
  belgeNo: string;
  islemTuru: BankaIslemTuru;
  aciklama: string;
  /** Kuruş; giriş ve çıkıştan yalnızca biri sıfırdan büyüktür. */
  giris: number;
  cikis: number;
  /** Para yatırma / çekmede kasa. */
  kasaId?: string;
  /** Gelen / giden havalede cari kart. */
  cariId?: string;
  /** Virmanda karşı banka hesabı. */
  karsiBankaHesapId?: string;
  /** Masraf satırlarında masraf türü. */
  masrafTuru?: BankaMasrafTuru;
  /** Çek ödemesinde çek. */
  cekId?: string;
  /** Aynı işlemden doğan satırları bağlar (kasa/cari hareketi ve masraf satırlarıyla ortak). */
  islemId: string;
}

/* ------------------------------------------------------------------ */
/* Girişler (form → API gövdesi)                                       */
/* ------------------------------------------------------------------ */

export interface BankaHesabiGirisi {
  kod: string;
  banka: string;
  sube?: string;
  hesapNo?: string;
  /** Boş (ya da yalnızca "TR") bırakılabilir; doluysa geçerli olmalıdır. */
  iban?: string;
  aciklama?: string;
  acilisBakiyesi?: number;
  acilisTarihi?: string;
  varsayilan?: boolean;
}

/**
 * Banka hesabı açılış fişi: yalnızca bu hesaba "devir" girişi yazar (102 Bankalar B / 500 Sermaye·devir A).
 * Kasaya, cariye veya başka hesaba yansımaz; gelir-gider ve nakit akışına girmez.
 * Vadesiz hesap eksi bakiye veremeyeceği için açılış fişi her zaman giriştir.
 */
export interface BankaAcilisFisiGirisi {
  bankaHesapId: string;
  tarih: string;
  belgeNo: string;
  tutar: number;
  aciklama: string;
}

/** Ortak alanlar; isteğe bağlı masraf, aynı işlemde ayrı masraf satırı olarak yazılır. */
interface BankaIslemOrtak {
  bankaHesapId: string;
  tarih: string;
  belgeNo: string;
  tutar: number;
  aciklama: string;
}

export interface BankaKasaIslemGirisi extends BankaIslemOrtak {
  tur: 'para-yatirma' | 'para-cekme';
  kasaId: string;
}

export interface BankaVirmanGirisi extends BankaIslemOrtak {
  tur: 'virman';
  /** Paranın gideceği hesap. */
  hedefBankaHesapId: string;
  masraf?: number;
  bsmv?: boolean;
}

export interface BankaHavaleGirisi extends BankaIslemOrtak {
  tur: 'gelen-havale' | 'giden-havale';
  cariId: string;
  /** Havale/EFT ücreti (giden havalede). */
  masraf?: number;
  bsmv?: boolean;
}

export interface BankaMasrafGirisi extends BankaIslemOrtak {
  tur: 'masraf';
  masrafTuru: BankaMasrafTuru;
  /** true ise ayrıca %5 BSMV satırı yazılır. */
  bsmv?: boolean;
}

export type BankaIslemGirisi = BankaKasaIslemGirisi | BankaVirmanGirisi | BankaHavaleGirisi | BankaMasrafGirisi;

/** "TR12 0006 …" biçimini sadeleştirir; TR + 24 rakam = 26 karakter. */
export function ibanTemizle(iban: string) {
  return iban.replace(/\s+/g, '').toUpperCase();
}

/** IBAN alanı boş mu? (Form "TR" ile başladığı için yalnızca "TR" de boş sayılır.) */
export function ibanBos(iban: string | undefined) {
  const t = ibanTemizle(iban ?? '');
  return t === '' || t === 'TR';
}

/** IBAN'ı dörtlü gruplar halinde biçimlendirir. */
export function ibanBicimle(iban: string) {
  return ibanTemizle(iban).replace(/(.{4})/g, '$1 ').trim();
}

/** TR IBAN doğrulaması: uzunluk + mod-97 kontrolü. */
export function ibanGecerli(iban: string) {
  const t = ibanTemizle(iban);
  if (!/^TR\d{24}$/.test(t)) return false;
  const yeniden = t.slice(4) + t.slice(0, 4);
  const sayisal = yeniden.replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let kalan = 0;
  for (const ch of sayisal) kalan = (kalan * 10 + Number(ch)) % 97;
  return kalan === 1;
}
