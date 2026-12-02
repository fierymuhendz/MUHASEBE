/**
 * Raporların ortak hesap yardımcıları (saf fonksiyonlar). Hepsi depodaki ham verilerden,
 * verilen tarih aralığına göre hesaplanır; tutarlar kuruştur.
 */
import {
  FATURA_TARAF,
  faturaSatirHesapla,
  stokYuruyen,
  type BankaMasrafTuru,
  type CariKart,
  type Fatura,
  type StokKart,
} from '@muhasebe/shared';
import type { CariStore } from '@/data/cariStore';
import { gunEkle } from '@/components/form';
import { cariAdi } from '../cari/cariUi';
import { gunFarki } from '../cek/cekUi';
import type { RaporFiltre } from './raporModel';

export type Veri = CariStore;

export const araliktaMi = (t: string, f: Pick<RaporFiltre, 'bas' | 'bit'>) => t >= f.bas && t <= f.bit;

const AY_KISA = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
export const ayEtiket = (ym: string) => `${AY_KISA[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;

/** Aralıktaki aylar ('YYYY-MM'); en çok 24 ay. */
export function aylar(bas: string, bit: string): string[] {
  const sonuc: string[] = [];
  let y = Number(bas.slice(0, 4));
  let m = Number(bas.slice(5, 7));
  const sonY = Number(bit.slice(0, 4));
  const sonM = Number(bit.slice(5, 7));
  while ((y < sonY || (y === sonY && m <= sonM)) && sonuc.length < 24) {
    sonuc.push(`${y}-${String(m).padStart(2, '0')}`);
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  return sonuc;
}

export const cariEtiket = (c: CariKart | undefined) => (c ? cariAdi(c) : '—');

/** Faturanın karşı tarafı (cari ya da perakende müşteri). */
export function faturaTarafAdi(v: Veri, f: Fatura) {
  const c = v.cariById(f.cariId);
  return c ? cariAdi(c) : f.musteriAdi || 'Perakende müşteri';
}

/** KDV hariç net tutar (matrah). */
export const faturaMatrah = (f: Fatura) => f.toplam.araToplam - f.toplam.iskontoToplam;

/** Net etki işareti: iade faturaları negatif. */
export const faturaIsaret = (f: Fatura) => (FATURA_TARAF[f.tur].iade ? -1 : 1);

export const satisFaturasiMi = (f: Fatura) => FATURA_TARAF[f.tur].taraf === 'satis';

/* ------------------------------------------------------------------ */
/* Cari                                                                 */
/* ------------------------------------------------------------------ */

/** Bir carinin tarih aralığındaki devreden / borç / alacak / bakiye özeti. */
/**
 * Dönem özeti. `acilisDevirde` true ise dönem içindeki açılış fişleri (devir) borç/alacak yerine
 * Devreden sütununa yazılır (bakiye listeleri). Ekstrelerde false kalır; açılış fişi satır olarak görünür.
 */
export function cariDonem(v: Veri, cariId: string, f: Pick<RaporFiltre, 'bas' | 'bit'>, acilisDevirde = false) {
  let devir = 0;
  let borc = 0;
  let alacak = 0;
  for (const h of v.hareketler) {
    if (h.cariId !== cariId || h.tarih > f.bit) continue;
    if (h.tarih < f.bas || (acilisDevirde && h.islemTuru === 'devir')) devir += h.borc - h.alacak;
    else {
      borc += h.borc;
      alacak += h.alacak;
    }
  }
  return { devir, borc, alacak, bakiye: devir + borc - alacak };
}

/** Tarih itibarıyla cari bakiye (pozitif: cari borçlu). */
export function cariBakiyeTarihte(v: Veri, cariId: string, tarih: string) {
  let b = 0;
  for (const h of v.hareketler) if (h.cariId === cariId && h.tarih <= tarih) b += h.borc - h.alacak;
  return b;
}

export const YAS_DILIMLERI = ['Vadesi gelmemiş', '0–30 gün', '31–60 gün', '61–90 gün', '90+ gün'] as const;

/**
 * Yaşlandırma: bakiyeyi kapatmayan (açık) kalemler FIFO ile bulunur — tahsilat/ödemeler en eski
 * kalemleri kapatır, yani açık kalan en yeni kalemlerdir. Açık kalemin yaşı = rapor tarihi − vade
 * (vade yoksa belge tarihi + carinin vade günü).
 */
export function cariYaslandirma(v: Veri, cari: CariKart, tarih: string) {
  const hs = v.hareketler.filter((h) => h.cariId === cari.id && h.tarih <= tarih);
  const net = hs.reduce((t, h) => t + h.borc - h.alacak, 0);
  const dilim = [0, 0, 0, 0, 0];
  let kalan = Math.abs(net);
  let agirlikliGun = 0;
  if (net !== 0) {
    const kalemler = hs
      .filter((h) => (net > 0 ? h.borc > 0 : h.alacak > 0))
      .sort((a, b) => b.tarih.localeCompare(a.tarih)); // en yeni önce
    for (const h of kalemler) {
      if (kalan <= 0) break;
      const tutar = Math.min(kalan, net > 0 ? h.borc : h.alacak);
      kalan -= tutar;
      const vade = h.vadeTarihi ?? gunEkle(h.tarih, cari.vadeGun ?? 0);
      const gun = gunFarki(vade, tarih);
      const i = gun < 0 ? 0 : gun <= 30 ? 1 : gun <= 60 ? 2 : gun <= 90 ? 3 : 4;
      dilim[i]! += tutar;
      agirlikliGun += Math.max(gun, 0) * tutar;
    }
    // Kalemlerle açıklanamayan kısım (ör. devir) en eski dilime yazılır.
    if (kalan > 0) dilim[4]! += kalan;
  }
  const vadesiGecmis = dilim[1]! + dilim[2]! + dilim[3]! + dilim[4]!;
  return { net, dilim, vadesiGecmis, ortGecikme: net ? Math.round(agirlikliGun / Math.abs(net)) : 0 };
}

/** Cari türüne ve bakiye yönüne göre TDHP grubu (likidite / borç-alacak raporları). */
export function cariHesapGrubu(c: CariKart, bakiye: number): { kod: string; ad: string; taraf: 'aktif' | 'pasif' } {
  const borclu = bakiye > 0;
  switch (c.tur) {
    case 'musteri':
      return borclu ? { kod: '120', ad: 'Alıcılar', taraf: 'aktif' } : { kod: '340', ad: 'Alınan sipariş avansları', taraf: 'pasif' };
    case 'tedarikci':
    case 'fason':
      return borclu ? { kod: '159', ad: 'Verilen sipariş avansları', taraf: 'aktif' } : { kod: '320', ad: 'Satıcılar', taraf: 'pasif' };
    case 'personel':
      return borclu ? { kod: '196', ad: 'Personel avansları', taraf: 'aktif' } : { kod: '335', ad: 'Personele borçlar', taraf: 'pasif' };
    default:
      return borclu ? { kod: '136', ad: 'Diğer çeşitli alacaklar', taraf: 'aktif' } : { kod: '336', ad: 'Diğer çeşitli borçlar', taraf: 'pasif' };
  }
}

/* ------------------------------------------------------------------ */
/* Kasa / banka                                                         */
/* ------------------------------------------------------------------ */

/** Bkz. `cariDonem`: `acilisDevirde` dönem içi açılış fişlerini Devreden'e yazar. */
export function kasaDonem(v: Veri, kasaId: string, f: Pick<RaporFiltre, 'bas' | 'bit'>, acilisDevirde = false) {
  let devir = 0;
  let giris = 0;
  let cikis = 0;
  for (const h of v.kasaHareketleri) {
    if (h.kasaId !== kasaId || h.tarih > f.bit) continue;
    if (h.tarih < f.bas || (acilisDevirde && h.islemTuru === 'devir')) devir += h.giris - h.cikis;
    else {
      giris += h.giris;
      cikis += h.cikis;
    }
  }
  return { devir, giris, cikis, bakiye: devir + giris - cikis };
}

/** Bkz. `cariDonem`: `acilisDevirde` dönem içi açılış fişlerini Devreden'e yazar. */
export function bankaDonem(v: Veri, hesapId: string, f: Pick<RaporFiltre, 'bas' | 'bit'>, acilisDevirde = false) {
  let devir = 0;
  let giris = 0;
  let cikis = 0;
  for (const h of v.bankaHareketleri) {
    if (h.bankaHesapId !== hesapId || h.tarih > f.bit) continue;
    if (h.tarih < f.bas || (acilisDevirde && h.islemTuru === 'devir')) devir += h.giris - h.cikis;
    else {
      giris += h.giris;
      cikis += h.cikis;
    }
  }
  return { devir, giris, cikis, bakiye: devir + giris - cikis };
}

/** Tarih itibarıyla toplam hazır değerler (kasa + banka). */
export function nakitTarihte(v: Veri, tarih: string) {
  let kasa = 0;
  let banka = 0;
  for (const h of v.kasaHareketleri) if (h.tarih <= tarih) kasa += h.giris - h.cikis;
  for (const h of v.bankaHareketleri) if (h.tarih <= tarih) banka += h.giris - h.cikis;
  return { kasa, banka };
}

/** Banka masraf türünün gelir tablosu grubu. */
export const MASRAF_GRUP: Record<BankaMasrafTuru, '770' | '653' | '780'> = {
  'havale-eft': '770',
  'hesap-isletim': '770',
  komisyon: '653',
  'pos-komisyon': '653',
  bsmv: '770',
  faiz: '780',
  diger: '770',
};

/* ------------------------------------------------------------------ */
/* Stok                                                                 */
/* ------------------------------------------------------------------ */

/** Tarih itibarıyla stok yürüyüşü (yalnızca o tarihe kadarki hareketler). */
export function stokTarihte(v: Veri, stokId: string, tarih: string) {
  return stokYuruyen(v.stokHareketleri.filter((h) => h.stokId === stokId && h.tarih <= tarih));
}

/** Dönem içi satış performansı: net satış (belge), satılan malın maliyeti, brüt kâr. */
export function stokDonemKar(v: Veri, stok: StokKart, f: Pick<RaporFiltre, 'bas' | 'bit'>) {
  let satisMiktar = 0;
  let netSatis = 0;
  let smm = 0;
  if (stok.tur === 'hizmet') {
    // Hizmetler stok hareketi oluşturmaz; satış tutarı fatura satırlarından gelir, maliyet takip edilmez.
    for (const fa of v.faturalar) {
      if (!araliktaMi(fa.tarih, f) || !satisFaturasiMi(fa)) continue;
      for (const s of fa.satirlar) {
        if (s.stokId !== stok.id) continue;
        const isaret = faturaIsaret(fa);
        satisMiktar += isaret * s.miktar;
        netSatis += isaret * faturaSatirHesapla(s).net;
      }
    }
    return { satisMiktar, netSatis, smm: 0, kar: netSatis };
  }
  const { satirlar } = stokTarihte(v, stok.id, f.bit);
  for (const r of satirlar) {
    if (r.tarih < f.bas) continue;
    if (r.hareketTuru === 'satis') {
      satisMiktar += r.miktar;
      netSatis += r.tutar;
      smm -= r.maliyetEtkisi;
    } else if (r.hareketTuru === 'satis-iade') {
      satisMiktar -= r.miktar;
      netSatis -= r.tutar;
      smm -= r.maliyetEtkisi;
    }
  }
  return { satisMiktar, netSatis, smm, kar: netSatis - smm };
}

/* ------------------------------------------------------------------ */
/* Fatura / KDV / gelir tablosu                                         */
/* ------------------------------------------------------------------ */

export interface KdvOran {
  oran: number;
  satisMatrah: number;
  satisKdv: number;
  satisIadeMatrah: number;
  satisIadeKdv: number;
  alisMatrah: number;
  alisKdv: number;
  alisIadeMatrah: number;
  alisIadeKdv: number;
}

export interface KdvOzet {
  oranlar: KdvOran[];
  /** 391: satış KDV + alış iadesi KDV. */
  hesaplanan: number;
  /** 191: alış KDV + satış iadesi KDV. */
  indirilecek: number;
  /** Müstahsil: GV stopajı (360) ve Bağ-Kur kesintisi (361). */
  stopaj: number;
  sgk: number;
}

/** Satır bazında KDV dökümü (müstahsil makbuzu KDV'siz; stopaj/SGK ayrı). */
export function kdvHesapla(faturalar: Fatura[]): KdvOzet {
  const m = new Map<number, KdvOran>();
  let stopaj = 0;
  let sgk = 0;
  for (const fa of faturalar) {
    if (fa.tur === 'mustahsil-makbuzu') {
      stopaj += fa.toplam.stopaj;
      sgk += fa.toplam.sgkKesinti;
      continue;
    }
    const { taraf, iade } = FATURA_TARAF[fa.tur];
    for (const s of fa.satirlar) {
      const t = faturaSatirHesapla(s);
      const o = m.get(s.kdvOrani) ?? { oran: s.kdvOrani, satisMatrah: 0, satisKdv: 0, satisIadeMatrah: 0, satisIadeKdv: 0, alisMatrah: 0, alisKdv: 0, alisIadeMatrah: 0, alisIadeKdv: 0 };
      if (taraf === 'satis' && !iade) {
        o.satisMatrah += t.net;
        o.satisKdv += t.kdv;
      } else if (taraf === 'satis') {
        o.satisIadeMatrah += t.net;
        o.satisIadeKdv += t.kdv;
      } else if (!iade) {
        o.alisMatrah += t.net;
        o.alisKdv += t.kdv;
      } else {
        o.alisIadeMatrah += t.net;
        o.alisIadeKdv += t.kdv;
      }
      m.set(s.kdvOrani, o);
    }
  }
  const oranlar = [...m.values()].sort((a, b) => a.oran - b.oran);
  const hesaplanan = oranlar.reduce((t, o) => t + o.satisKdv + o.alisIadeKdv, 0);
  const indirilecek = oranlar.reduce((t, o) => t + o.alisKdv + o.satisIadeKdv, 0);
  return { oranlar, hesaplanan, indirilecek, stopaj, sgk };
}

export interface GelirTablosu {
  brutSatis: number;
  satisIade: number;
  netSatis: number;
  smm: number;
  brutKar: number;
  /** Stoğa girmeyen (hizmet/gider) alım satırları, iadeler düşülmüş. */
  hizmetGider: number;
  bankaGenelYonetim: number;
  faaliyetKari: number;
  komisyon: number;
  finansman: number;
  donemKari: number;
  /** Bilgi: dönem içi stoğa giren net alımlar (mal + müstahsil). */
  stokAlimlari: number;
}

/** Fatura satırı stoğa giriyor mu (stok kartı seçilmiş ve hizmet değil). */
const stokluSatir = (v: Veri, stokId: string | undefined) => {
  const st = v.stokById(stokId);
  return !!st && st.tur !== 'hizmet';
};

/** Dönem gelir tablosu özeti (yönetim raporu; yevmiye kayıtlarına değil, belge verisine dayanır). */
export function gelirTablosu(v: Veri, f: Pick<RaporFiltre, 'bas' | 'bit'>): GelirTablosu {
  let brutSatis = 0;
  let satisIade = 0;
  let hizmetGider = 0;
  let stokAlimlari = 0;
  for (const fa of v.faturalar) {
    if (!araliktaMi(fa.tarih, f)) continue;
    const { taraf, iade } = FATURA_TARAF[fa.tur];
    if (taraf === 'satis') {
      if (iade) satisIade += faturaMatrah(fa);
      else brutSatis += faturaMatrah(fa);
      continue;
    }
    for (const s of fa.satirlar) {
      const net = faturaSatirHesapla(fa.tur === 'mustahsil-makbuzu' ? { ...s, kdvOrani: 0 } : s).net;
      const isaret = iade ? -1 : 1;
      if (stokluSatir(v, s.stokId)) stokAlimlari += isaret * net;
      else hizmetGider += isaret * net;
    }
  }
  let smm = 0;
  for (const st of v.stoklar) if (st.tur !== 'hizmet') smm += stokDonemKar(v, st, f).smm;
  let bankaGenelYonetim = 0;
  let komisyon = 0;
  let finansman = 0;
  for (const h of v.bankaHareketleri) {
    if (h.islemTuru !== 'masraf' || !h.masrafTuru || !araliktaMi(h.tarih, f)) continue;
    const g = MASRAF_GRUP[h.masrafTuru];
    if (g === '770') bankaGenelYonetim += h.cikis;
    else if (g === '653') komisyon += h.cikis;
    else finansman += h.cikis;
  }
  const netSatis = brutSatis - satisIade;
  const brutKar = netSatis - smm;
  const faaliyetKari = brutKar - hizmetGider - bankaGenelYonetim;
  return {
    brutSatis,
    satisIade,
    netSatis,
    smm,
    brutKar,
    hizmetGider,
    bankaGenelYonetim,
    faaliyetKari,
    komisyon,
    finansman,
    donemKari: faaliyetKari - komisyon - finansman,
    stokAlimlari,
  };
}

/** Yüzde (bir ondalık); payda sıfırsa null. */
export const yuzde = (pay: number, payda: number) => (payda ? Math.round((pay / payda) * 1000) / 10 : null);

export const yuzdeMetin = (n: number | null) => (n == null ? '—' : `${n < 0 ? '-' : ''}%${Math.abs(n).toLocaleString('tr-TR')}`);

/**
 * Aylık tablolarda hareketsiz ayların kolonlarını atar (satır: [etiket, ...aylar, toplam]).
 * Hiç hareket yoksa son ay kalır.
 */
export function bosAylariAt<T extends { hucreler: unknown[] }>(ay: string[], aktif: boolean[], satirlar: T[]) {
  let idx = ay.map((_, i) => i).filter((i) => aktif[i]);
  if (!idx.length) idx = [ay.length - 1];
  return {
    aylar: idx.map((i) => ay[i]!),
    satirlar: satirlar.map((s) => ({ ...s, hucreler: [s.hucreler[0], ...idx.map((i) => s.hucreler[i + 1]), s.hucreler[s.hucreler.length - 1]] })),
  };
}
