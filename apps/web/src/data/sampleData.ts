/**
 * Örnek veriler. Backend bağlandığında bu değerler API'den gelecek.
 * Tutarlar kuruş cinsindendir (bkz. @muhasebe/shared → formatMoney).
 */

export interface SummaryFigure {
  key: 'kasa' | 'banka' | 'alacak' | 'borc';
  label: string;
  value: number;
  /** Kısa açıklama, örn. "3 kasa" */
  hint: string;
}

export const SUMMARY: SummaryFigure[] = [
  { key: 'kasa', label: 'Kasadaki nakit', value: 4_825_050, hint: '2 kasa' },
  { key: 'banka', label: 'Bankadaki nakit', value: 128_436_275, hint: '4 hesap' },
  { key: 'alacak', label: 'Cari alacak toplamı', value: 87_215_400, hint: '42 cari' },
  { key: 'borc', label: 'Cari borç toplamı', value: 53_980_120, hint: '27 cari' },
];

/** Ana ekrandaki modül kartlarının altında görünen kısa durum bilgisi. */
export const MODULE_STATS: Record<string, string> = {
  '/cari': '186 kart · 9 vadesi geçmiş',
  '/kasa': 'Bugün 12 hareket',
  '/banka': '4 hesap · 3 bekleyen EFT',
  '/cek': 'Portföyde 14 çek · 3 bu hafta',
  '/faturalar': 'Bu ay 64 fatura',
  '/stok': '312 ürün · 8 kritik stokta',
  '/raporlar': 'Mizan, bilanço, KDV',
};
