/**
 * Raporların ortak veri modeli. Her rapor, filtreye göre bir `RaporSonuc` üretir;
 * ekran, yazdırma ve CSV (Excel) dışa aktarımı aynı modelden çizilir.
 * Para değerleri kuruş (tam sayı) olarak tutulur, yalnızca gösterimde biçimlenir.
 */
import type { CariTur, StokTur } from '@muhasebe/shared';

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
}

export interface Bolum {
  baslik: string;
  aciklama?: string;
  /** Genel raporda bölümleri modül başlıkları altında toplar. */
  kisim?: string;
  kolonlar: Kolon[];
  satirlar: Satir[];
  /** Alt toplam satırı. */
  toplam?: Deger[];
  /** Satır yoksa gösterilecek metin. */
  bos?: string;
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

export type TarihModu = 'aralik' | 'itibariyle' | 'yok';

export type FiltreAlan = 'cari' | 'cariTur' | 'kasa' | 'banka' | 'stok' | 'stokTur' | 'taraf' | 'sadeceBakiyeli';

export interface RaporFiltre {
  bas: string;
  bit: string;
  cariId: string;
  cariTur: CariTur | '';
  kasaId: string;
  bankaId: string;
  stokId: string;
  stokTur: StokTur | '';
  /** Yaşlandırma: alacaklarımız / borçlarımız. */
  taraf: 'alacak' | 'borc';
  sadeceBakiyeli: boolean;
}

export type RaporGrup = 'ozet' | 'cari' | 'nakit' | 'stok' | 'fatura' | 'cek';

export const RAPOR_GRUP_ETIKET: Record<RaporGrup, { baslik: string; aciklama: string }> = {
  ozet: { baslik: 'Özet ve yönetici raporları', aciklama: 'Kâr/zarar, gelir-gider, KDV, likidite ve tek sayfalık genel durum' },
  cari: { baslik: 'Cari raporları', aciklama: 'Ekstre, bakiye listesi, yaşlandırma, borç/alacak durumu' },
  nakit: { baslik: 'Kasa ve banka raporları', aciklama: 'Hareket dökümleri, bakiyeler ve nakit akışı' },
  stok: { baslik: 'Stok raporları', aciklama: 'Envanter, hareketler, ürün kârlılığı ve kritik stok' },
  fatura: { baslik: 'Fatura raporları', aciklama: 'Satış/alış listeleri, KDV, cariye ve ürüne göre dağılım, Ba-Bs' },
  cek: { baslik: 'Çek raporları', aciklama: 'Çek portföyü ve vade analizi' },
};
