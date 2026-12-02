/**
 * Silme ve "Son Silinenler" (geri yükleme) tipleri.
 *
 * Silme birimi bir İŞLEMDİR: aynı `islemId`'yi taşıyan cari, kasa, banka, stok satırları ve fatura belgesi
 * birlikte silinir (ör. para yatırma silinince kasa ve banka satırı, fatura silinince cari/stok/kasa satırları).
 * Kartlar (cari, kasa, banka hesabı, stok) yalnızca hiç hareketi yokken silinebilir.
 * Silinen her şeyin tam kopyası `veri` içinde saklanır; geri yükleme bu kopyayı aynen geri yazar.
 */
import type { BankaHareket, BankaHesabi } from './banka.js';
import type { BelgeKaydi } from './belge.js';
import type { CariHareket, CariKart, Cek, Fatura } from './cari.js';
import type { Kasa, KasaHareket } from './kasa.js';
import type { StokHareket, StokKart } from './stok.js';

/** Silinecek kaydı tanımlar. Çek, bağlı giriş/çıkış işlemi üzerinden silinir. */
export type SilmeHedefi =
  | { tur: 'islem'; islemId: string }
  /** cikis=true: çekin çıkış (ciro) işlemi silinir; varsayılan alınan çekte giriş, kendi çekimizde çıkış. */
  | { tur: 'cek'; id: string; cikis?: boolean }
  | { tur: 'cari'; id: string }
  | { tur: 'kasa'; id: string }
  | { tur: 'banka-hesabi'; id: string }
  | { tur: 'stok'; id: string };

/** Son Silinenler listesindeki modül filtresi. */
export type SilinenModul = 'cari' | 'kasa' | 'banka' | 'fatura' | 'stok' | 'cek';

export const SILINEN_MODUL_ETIKET: Record<SilinenModul, string> = {
  cari: 'Cari',
  kasa: 'Kasa',
  banka: 'Banka',
  fatura: 'Fatura',
  stok: 'Stok',
  cek: 'Çek',
};

/** Silme ile değişen çekin önceki ve sonraki hali (sonra = null: çek kaydı silindi). */
export interface SilinenCekDegisimi {
  once: Cek;
  sonra: Cek | null;
}

/** Silinen kayıtların tam kopyası. */
export interface SilinenVeri {
  hareketler?: CariHareket[];
  kasaHareketleri?: KasaHareket[];
  bankaHareketleri?: BankaHareket[];
  stokHareketleri?: StokHareket[];
  faturalar?: Fatura[];
  cekler?: SilinenCekDegisimi[];
  cariler?: CariKart[];
  kasalar?: Kasa[];
  bankaHesaplari?: BankaHesabi[];
  stoklar?: StokKart[];
  /** İşleme eklenmiş belgeler (dosyalar dosya deposunda kalır; geri yüklemede bağlantı geri gelir). */
  belgeler?: BelgeKaydi[];
}

export interface SilinenKayit {
  id: string;
  /** 'islem' = hareket/fatura/çek işlemi; 'belge' = işleme eklenmiş tek belge; diğerleri kart silme. */
  tur: 'islem' | 'belge' | 'cari' | 'kasa' | 'banka-hesabi' | 'stok';
  modul: SilinenModul;
  /** Örn. "Satış Faturası SF-2026-0012". */
  baslik: string;
  /** Tarih, cari/kasa/banka adları gibi kısa bilgi. */
  ozet: string;
  /** Kuruş. */
  tutar?: number;
  /** Birlikte silinen bağlı kayıtlar (ör. "1 kasa satırı · Merkez Kasa"). */
  etkiler: string[];
  /** Kullanıcının girdiği silme nedeni (zorunlu). */
  aciklama: string;
  silen: string;
  /** ISO zaman damgası. */
  silmeZamani: string;
  veri: SilinenVeri;
  geriYukleme?: { kullanici: string; zaman: string };
}
