/**
 * Raporların ortak veri modeli. Her rapor, filtreye göre bir `RaporSonuc` üretir;
 * ekran, yazdırma ve CSV (Excel) dışa aktarımı aynı modelden çizilir.
 * Para değerleri kuruş (tam sayı) olarak tutulur, yalnızca gösterimde biçimlenir.
 */

/**
 * Kolon tipleri:
 * - `para`: kuruş, `formatMoney` ile gösterilir.
 * - `bakiye`: işaretli kuruş; mutlak değer + B (borçlu) / A (alacaklı).
 * - `miktar`: ondalıklı miktar. `yuzde`: 12.5 → %12,5. `tarih`: ISO.
 */
export type KolonTip = 'metin' | 'para' | 'bakiye' | 'miktar' | 'sayi' | 'yuzde' | 'tarih';

export interface Kolon {
  baslik: string;
  tip?: KolonTip;
  /** Mobilde ve dar ekranda gizlenebilecek ikincil kolon. */
  ikincil?: boolean;
}

export type Deger = string | number | null | undefined;

export interface Satir {
  hucreler: Deger[];
  /** Satıra tıklanınca gidilecek sayfa (cari kartı, fatura, stok kartı…). */
  link?: string;
  /** `ara`: ara toplam / devreden satırı, `baslik`: grup başlığı, `vurgu`: sonuç satırı, `uyari`: dikkat gerektiren satır. */
  stil?: 'ara' | 'baslik' | 'vurgu' | 'uyari' | 'soluk';
  /** Satırın kaydı (düzenlenebilir hücre kaydedilirken verilir; ör. stok kartı kimliği). */
  anahtar?: string;
}

export interface Bolum {
  baslik: string;
  aciklama?: string;
  /** Bölümleri başlıklar altında toplar. */
  kisim?: string;
  kolonlar: Kolon[];
  satirlar: Satir[];
  /** Alt toplam satırı. */
  toplam?: Deger[];
  /** Satır yoksa gösterilecek metin. */
  bos?: string;
  /** Uzun tablolar ekranda kendi içinde kaydırılır (başlık ve toplam sabit kalır); yazdırmada tamamı basılır. */
  kaydir?: boolean;
  /** Ekranda tutar girişi olarak gösterilen kolon (değer kuruş ya da null); kaydı sayfa yapar (`girisKaydet`). */
  duzenlenebilirKolon?: number;
}

export type KpiTon = 'pozitif' | 'negatif' | 'uyari' | 'notr';

export interface Kpi {
  etiket: string;
  /** Kuruş (para) ya da hazır metin. */
  deger: number | string;
  ipucu?: string;
  ton?: KpiTon;
}

export interface RaporSonuc {
  kpiler?: Kpi[];
  bolumler: Bolum[];
  /** Raporun altında gösterilen açıklamalar (yöntem, kapsam dışı kalanlar). */
  notlar?: string[];
}
