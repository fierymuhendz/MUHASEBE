/**
 * Vadeli ve açık hesap fatura takibi.
 *
 * Satış ve alış faturalarında ödeme şekli seçilir: peşin, vadeli (vade tarihi zorunlu) ya da açık hesap
 * (vadesiz). Peşin olmayan faturalar ödenene kadar üç listeden birinde görünür:
 * - Vadesi gelenler: vade tarihi bugün ya da geçmiş, kalan tutarı olan vadeli faturalar (gecikme günü ile).
 * - Vadesi gelmeyenler: vade tarihi ileride olan vadeli faturalar.
 * - Açık hesap: vadesiz faturalar.
 *
 * "Ödendi işaretle" YALNIZCA takip işaretidir: kasa, banka ya da cari hareketi oluşturmaz (tahsilat/ödeme
 * fişi kullanıcı tarafından ayrıca girilir). Kısmi ödeme desteklenir: işaretlenen tutarlar toplanır,
 * kalan tutar sıfırlanınca fatura listeden düşer; işaretler geri alınabilir.
 * Bu faturaya iade faturası kesildiyse (iade edilen fatura no aynı) iade tutarı da kalandan düşülür.
 *
 * Cari hesabı kapanmış (bakiyesi sıfır) carinin açık faturaları otomatik olarak tahsil edildi / ödendi sayılır:
 * kalan sıfırlanır ve listelerden düşer (`cariKapali`). Bu da işaret yazmadan hesaplanır; cariye yeni hareket
 * girilip bakiye sıfırdan çıkarsa faturalar yeniden listeye döner.
 */
import { FATURA_TARAF, type Fatura, type FaturaOdemeTipi } from './cari.js';

/** Faturaya düşülen ödeme işareti (kısmi ya da tam). Hareket oluşturmaz. */
export interface FaturaOdemeIsareti {
  id: string;
  faturaId: string;
  /** Ödemenin yapıldığı tarih (ISO). */
  tarih: string;
  /** Kuruş, > 0. */
  tutar: number;
  aciklama?: string;
  /** İşaretleyen kullanıcı ve zaman (ISO zaman damgası). */
  kullanici: string;
  zaman: string;
}

export type VadeDurumu = 'vadesi-gelen' | 'vadesi-gelmeyen' | 'acik-hesap';

export const VADE_DURUM_ETIKET: Record<VadeDurumu, string> = {
  'vadesi-gelen': 'Vadesi gelenler',
  'vadesi-gelmeyen': 'Vadesi gelmeyenler',
  'acik-hesap': 'Açık hesap',
};

/** tahsil: satış tarafı (bize ödenecek), odeme: alış tarafı (bizim ödeyeceğimiz). */
export type VadeYonu = 'tahsil' | 'odeme';

export interface FaturaTakip {
  fatura: Fatura;
  tip: Exclude<FaturaOdemeTipi, 'pesin'>;
  yon: VadeYonu;
  /** Fatura tutarı (cariye yazılan, kuruş). */
  tutar: number;
  /** İşaretlenen ödemeler toplamı. */
  odenen: number;
  /** Bu faturaya kesilen iade faturaları toplamı. */
  iade: number;
  /** tutar − odenen − iade (en az 0); cari hesabı kapanmışsa 0. */
  kalan: number;
  /** Cari bakiyesi sıfır olduğu için otomatik kapandı (kapanmadan önceki kalan `kapanan`'da). */
  cariKapali: boolean;
  /** Cari hesabı kapandığı için düşülen tutar (cariKapali değilse 0). */
  kapanan: number;
  durum: VadeDurumu;
  /** Vadesi gelenlerde geçen gün (0 = bugün), gelmeyenlerde kalan gün (negatif değil); açık hesapta null. */
  gun: number | null;
  isaretler: FaturaOdemeIsareti[];
}

/** Faturanın geçerli ödeme şekli; iade faturalarında null (takip edilmez). Eski kayıtlar açık hesap sayılır. */
export function faturaOdemeTipi(f: Pick<Fatura, 'tur' | 'odemeTipi' | 'kasaId' | 'vadeTarihi'>): FaturaOdemeTipi | null {
  const t = FATURA_TARAF[f.tur];
  if (t.iade) return null;
  if (t.perakende && f.kasaId) return 'pesin';
  const tip = f.odemeTipi ?? 'acik-hesap';
  if (t.perakende && tip === 'pesin') return 'acik-hesap'; // kasası olmayan perakende peşin olamaz
  return tip === 'vadeli' && !f.vadeTarihi ? 'acik-hesap' : tip;
}

/** İki ISO tarih arasındaki gün farkı (b − a). */
export function gunFarkiISO(a: string, b: string) {
  const g = (s: string) => {
    const [y, m, d] = s.split('-').map(Number);
    return Date.UTC(y!, (m ?? 1) - 1, d ?? 1);
  };
  return Math.round((g(b) - g(a)) / 86_400_000);
}

/**
 * Bakiyesi sıfır olan (hesabı kapanmış) carilerin kimlikleri. Yalnızca hareketi olan cariler değerlendirilir:
 * hiç hareketi olmayan cari (ör. bakiyesi devredilmemiş, yalnızca faturası devredilmiş) kapalı sayılmaz.
 */
export function bakiyesiSifirCariler(hareketler: { cariId: string; borc: number; alacak: number }[]): Set<string> {
  const b = new Map<string, number>();
  for (const h of hareketler) b.set(h.cariId, (b.get(h.cariId) ?? 0) + h.borc - h.alacak);
  const s = new Set<string>();
  for (const [id, v] of b) if (v === 0) s.add(id);
  return s;
}

/**
 * Takipteki faturaları hesaplar. `hepsi=true` ise kalanı sıfır olanlar (ödenmiş) da döner;
 * varsayılan yalnızca kalanı olan faturalar. `kapaliCariler` (bkz. `bakiyesiSifirCariler`) verilirse bu
 * carilerin faturaları kapanmış sayılır.
 */
export function faturaTakipListesi(faturalar: Fatura[], isaretler: FaturaOdemeIsareti[], bugun: string, hepsi = false, kapaliCariler?: ReadonlySet<string>): FaturaTakip[] {
  const isaretMap = new Map<string, FaturaOdemeIsareti[]>();
  for (const i of isaretler) {
    const l = isaretMap.get(i.faturaId);
    if (l) l.push(i);
    else isaretMap.set(i.faturaId, [i]);
  }
  // İade faturaları: iade edilen fatura no + cari + taraf ile eşleşir. Aynı numara birden fazla faturada olabilir
  // (ör. önceki yıldan devreden fatura ile bu yılın faturası); iade yalnızca BİR faturaya düşer: iade tarihinden
  // önceki en yeni eşleşen fatura (yoksa en yeni eşleşen).
  const adaylar = new Map<string, Fatura[]>();
  for (const f of faturalar) {
    if (FATURA_TARAF[f.tur].iade) continue;
    const k = `${FATURA_TARAF[f.tur].taraf}|${f.cariId ?? ''}|${f.belgeNo.trim()}`;
    const l = adaylar.get(k);
    if (l) l.push(f);
    else adaylar.set(k, [f]);
  }
  const iadeMap = new Map<string, number>();
  for (const f of faturalar) {
    if (!FATURA_TARAF[f.tur].iade || !f.iadeFaturaNo) continue;
    const k = `${FATURA_TARAF[f.tur].taraf}|${f.cariId ?? ''}|${f.iadeFaturaNo.trim()}`;
    const l = (adaylar.get(k) ?? []).slice().sort((a, b) => b.tarih.localeCompare(a.tarih));
    const hedef = l.find((x) => x.tarih <= f.tarih) ?? l[0];
    if (hedef) iadeMap.set(hedef.id, (iadeMap.get(hedef.id) ?? 0) + f.toplam.cariTutar);
  }
  const sonuc: FaturaTakip[] = [];
  for (const f of faturalar) {
    const tip = faturaOdemeTipi(f);
    if (!tip || tip === 'pesin') continue;
    const taraf = FATURA_TARAF[f.tur].taraf;
    const fIsaretler = (isaretMap.get(f.id) ?? []).slice().sort((a, b) => a.tarih.localeCompare(b.tarih) || a.zaman.localeCompare(b.zaman));
    const odenen = fIsaretler.reduce((t, i) => t + i.tutar, 0);
    const iade = iadeMap.get(f.id) ?? 0;
    const tutar = f.toplam.cariTutar;
    const acik = Math.max(0, tutar - odenen - iade);
    const cariKapali = acik > 0 && !!f.cariId && !!kapaliCariler?.has(f.cariId);
    const kapanan = cariKapali ? acik : 0;
    const kalan = acik - kapanan;
    if (!hepsi && kalan <= 0) continue;
    let durum: VadeDurumu = 'acik-hesap';
    let gun: number | null = null;
    if (tip === 'vadeli' && f.vadeTarihi) {
      const fark = gunFarkiISO(bugun, f.vadeTarihi);
      durum = fark <= 0 ? 'vadesi-gelen' : 'vadesi-gelmeyen';
      gun = Math.abs(fark);
    }
    sonuc.push({ fatura: f, tip, yon: taraf === 'satis' ? 'tahsil' : 'odeme', tutar, odenen, iade, kalan, cariKapali, kapanan, durum, gun, isaretler: fIsaretler });
  }
  return sonuc;
}
