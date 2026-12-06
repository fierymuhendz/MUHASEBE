/**
 * Kasa modülü tipleri. Tutarlar kuruş, tarihler ISO `YYYY-MM-DD`.
 *
 * Kasa hareketi yönü (kasa açısından):
 * - GİRİŞ → kasaya nakit girer (100 Kasa borçlanır)
 * - ÇIKIŞ → kasadan nakit çıkar (100 Kasa alacaklanır)
 * Bakiye = Σgiriş − Σçıkış. Kasa hesabı alacak bakiyesi veremez (bakiye < 0 olamaz).
 *
 * Muhasebe karşılıkları (TDHP):
 * - Cari tahsilat:      100 B / 120 A   (cari ekstresine "Tahsilat Fişi" olarak yansır)
 * - Cari ödeme:         320 B / 100 A   (cari ekstresine "Ödeme Fişi" olarak yansır)
 * - Bankaya yatırılan:  102 B / 100 A
 * - Bankadan çekilen:   100 B / 102 A
 * - Çek tahsilatı:      100 B / 101 A   (portföydeki alınan çek nakit tahsil edilir)
 * - Çek ödemesi:        103 B / 100 A   (verdiğimiz kendi çekimiz kasadan ödenir)
 * - Perakende satış:    100 B / 600 + 391 A   (peşin perakende satış faturası)
 * - Perakende iade:     610 + 191 B / 100 A   (peşin perakende satış iadesi)
 */

export type KasaIslemTuru =
  | 'devir'
  | 'cari-tahsilat'
  | 'cari-odeme'
  | 'bankaya-yatirilan'
  | 'bankadan-cekilen'
  | 'cek-tahsilat'
  | 'cek-odeme'
  | 'perakende-satis'
  | 'perakende-iade'
  /** Cariye bağlı olmayan diğer giriş/çıkış (örn. Zirve'den aktarılan gider/gelir kalemleri). */
  | 'diger-giris'
  | 'diger-cikis';

export type KasaYon = 'giris' | 'cikis';

export const KASA_ISLEM_YON: Record<KasaIslemTuru, KasaYon> = {
  devir: 'giris',
  'cari-tahsilat': 'giris',
  'cari-odeme': 'cikis',
  'bankaya-yatirilan': 'cikis',
  'bankadan-cekilen': 'giris',
  'cek-tahsilat': 'giris',
  'cek-odeme': 'cikis',
  'perakende-satis': 'giris',
  'perakende-iade': 'cikis',
  'diger-giris': 'giris',
  'diger-cikis': 'cikis',
};

export const KASA_ISLEM_ETIKET: Record<KasaIslemTuru, string> = {
  devir: 'Açılış Fişi / Devir',
  'cari-tahsilat': 'Cari Tahsilat',
  'cari-odeme': 'Cari Ödeme',
  'bankaya-yatirilan': 'Bankaya Yatırılan',
  'bankadan-cekilen': 'Bankadan Çekilen',
  'cek-tahsilat': 'Çek Tahsilatı',
  'cek-odeme': 'Çek Ödemesi',
  'perakende-satis': 'Perakende Satış',
  'perakende-iade': 'Perakende Satış İadesi',
  'diger-giris': 'Diğer Giriş',
  'diger-cikis': 'Diğer Çıkış',
};

/** Yevmiye karşılığı (bilgi amaçlı gösterim). */
export const KASA_ISLEM_HESAP: Record<KasaIslemTuru, { borc: string; alacak: string }> = {
  devir: { borc: '100 Kasa', alacak: '500 Sermaye / devir' },
  'cari-tahsilat': { borc: '100 Kasa', alacak: '120 Alıcılar' },
  'cari-odeme': { borc: '320 Satıcılar', alacak: '100 Kasa' },
  'bankaya-yatirilan': { borc: '102 Bankalar', alacak: '100 Kasa' },
  'bankadan-cekilen': { borc: '100 Kasa', alacak: '102 Bankalar' },
  'cek-tahsilat': { borc: '100 Kasa', alacak: '101 Alınan Çekler' },
  'cek-odeme': { borc: '103 Verilen Çekler', alacak: '100 Kasa' },
  'perakende-satis': { borc: '100 Kasa', alacak: '600 Yurtiçi Satışlar + 391 Hesaplanan KDV' },
  'perakende-iade': { borc: '610 Satıştan İadeler + 191 İndirilecek KDV', alacak: '100 Kasa' },
  'diger-giris': { borc: '100 Kasa', alacak: '649 Diğer Olağan Gelirler / ilgili hesap' },
  'diger-cikis': { borc: '770 Genel Yönetim Giderleri / ilgili hesap', alacak: '100 Kasa' },
};

export interface Kasa {
  id: string;
  /** Örn. KASA-01. */
  kod: string;
  ad: string;
  paraBirimi: 'TRY';
  /** Varsayılan kasa (işlem formlarında önce seçilir). */
  varsayilan: boolean;
  aktif: boolean;
  aciklama?: string;
  olusturma: string;
}

export interface KasaHareket {
  id: string;
  kasaId: string;
  tarih: string;
  belgeNo: string;
  islemTuru: KasaIslemTuru;
  aciklama: string;
  /** Kuruş; giriş ve çıkıştan yalnızca biri sıfırdan büyüktür. */
  giris: number;
  cikis: number;
  /** Cari tahsilat/ödemede cari kart. */
  cariId?: string;
  /** Bankaya yatırılan / bankadan çekilende banka hesabı. */
  bankaHesapId?: string;
  /** Çek tahsilatı / ödemesinde çek. */
  cekId?: string;
  /** Perakende fatura tahsilatı / iadesinde fatura. */
  faturaId?: string;
  /** Aynı işlemden doğan satırları bağlar (cari hareketiyle ortak). */
  islemId: string;
}

/* ------------------------------------------------------------------ */
/* Girişler (form → API gövdesi)                                       */
/* ------------------------------------------------------------------ */

export interface KasaGirisi {
  kod: string;
  ad: string;
  aciklama?: string;
  /** Açılış bakiyesi (kuruş); > 0 ise devir hareketi oluşur. */
  acilisBakiyesi?: number;
  acilisTarihi?: string;
  varsayilan?: boolean;
}

export interface KasaCariIslemGirisi {
  tur: 'cari-tahsilat' | 'cari-odeme';
  kasaId: string;
  cariId: string;
  tarih: string;
  belgeNo: string;
  tutar: number;
  aciklama: string;
}

export interface KasaBankaIslemGirisi {
  tur: 'bankaya-yatirilan' | 'bankadan-cekilen';
  kasaId: string;
  bankaHesapId: string;
  tarih: string;
  belgeNo: string;
  tutar: number;
  aciklama: string;
}

/**
 * Kasa açılış fişi: yalnızca bu kasaya "devir" girişi yazar (100 Kasa B / 500 Sermaye·devir A).
 * Hiçbir cari, banka veya başka kasaya yansımaz; gelir-gider ve nakit akışına girmez.
 * Kasa eksi bakiye veremeyeceği için açılış fişi her zaman giriştir.
 */
export interface KasaAcilisFisiGirisi {
  kasaId: string;
  tarih: string;
  belgeNo: string;
  tutar: number;
  aciklama: string;
}

/** Çek tutarı çekten gelir; kısmi tahsilat/ödeme yoktur. */
export interface KasaCekIslemGirisi {
  tur: 'cek-tahsilat' | 'cek-odeme';
  kasaId: string;
  cekId: string;
  tarih: string;
  belgeNo: string;
  aciklama: string;
}

/** Hareketleri tarih sırasına (aynı gün içinde giriş sırasına) dizip yürüyen bakiye ekler. */
export function kasaYuruyenBakiye<T extends Pick<KasaHareket, 'tarih' | 'giris' | 'cikis'>>(hareketler: T[]): (T & { bakiye: number })[] {
  const sirali = hareketler.map((h, i) => ({ h, i })).sort((a, b) => a.h.tarih.localeCompare(b.h.tarih) || a.i - b.i);
  let bakiye = 0;
  return sirali.map(({ h }) => {
    bakiye += h.giris - h.cikis;
    return { ...h, bakiye };
  });
}

export function kasaBakiye(hareketler: Pick<KasaHareket, 'giris' | 'cikis'>[]): { giris: number; cikis: number; bakiye: number } {
  let giris = 0;
  let cikis = 0;
  for (const h of hareketler) {
    giris += h.giris;
    cikis += h.cikis;
  }
  return { giris, cikis, bakiye: giris - cikis };
}

/**
 * Gün sonu bakiyelerinin en düşüğü (`baslangic` tarihinden itibaren, o gün dahil). Kasa ve vadesiz banka hesabı
 * yalnızca bugünkü toplamda değil, geçmişteki hiçbir gün sonunda da eksiye düşmemeli: 1 Mart'ta gelen parayla
 * 15 Ocak tarihli ödeme yapılamaz. Hareket yoksa null.
 */
export function enDusukGunSonuBakiye(hareketler: Pick<KasaHareket, 'tarih' | 'giris' | 'cikis'>[], baslangic = ''): { tarih: string; bakiye: number } | null {
  const gunluk = new Map<string, number>();
  for (const h of hareketler) gunluk.set(h.tarih, (gunluk.get(h.tarih) ?? 0) + h.giris - h.cikis);
  let bakiye = 0;
  let enDusuk: { tarih: string; bakiye: number } | null = null;
  for (const tarih of [...gunluk.keys()].sort()) {
    bakiye += gunluk.get(tarih)!;
    if (tarih >= baslangic && (!enDusuk || bakiye < enDusuk.bakiye)) enDusuk = { tarih, bakiye };
  }
  return enDusuk;
}

/**
 * Değişiklik (ekleme/silme/düzenleme) hesabı herhangi bir gün sonunda eksiye düşürüyor mu? Değişiklikten önce de
 * eksi olan (ör. aktarılmış eski) günler yeni işlemi engellemez; yalnızca durumu kötüleştiren değişiklik engellenir.
 * Engel varsa eksiye düşülen gün ve bakiye döner.
 */
export function eksiGunSonu(
  once: Pick<KasaHareket, 'tarih' | 'giris' | 'cikis'>[],
  sonra: Pick<KasaHareket, 'tarih' | 'giris' | 'cikis'>[],
): { tarih: string; bakiye: number } | null {
  const s = enDusukGunSonuBakiye(sonra);
  if (!s || s.bakiye >= 0) return null;
  const o = enDusukGunSonuBakiye(once);
  return s.bakiye < Math.min(0, o?.bakiye ?? 0) ? s : null;
}
