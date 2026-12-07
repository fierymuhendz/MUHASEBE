/** Boş çalışma yılı deposu (yeni yıl ve eksik alanlar bununla tamamlanır). React'siz: araçlar da kullanır. */
import { VARSAYILAN_CARI_TUR_TANIMLARI } from '@muhasebe/shared';
import type { State } from './cariStore';
import { ORNEK_KASALAR } from './kasaData';

export const BOS_DURUM: State = {
  cariler: [],
  hareketler: [],
  cekler: [],
  kasalar: ORNEK_KASALAR.filter((k) => k.varsayilan),
  kasaHareketleri: [],
  bankaHesaplari: [],
  bankaHareketleri: [],
  stoklar: [],
  stokHareketleri: [],
  faturalar: [],
  silinenler: [],
  belgeler: [],
  faturaOdemeleri: [],
  devredenFaturalar: [],
  devirler: [],
  cariTurleri: VARSAYILAN_CARI_TUR_TANIMLARI,
  stokRaporFiyatlari: [],
};
