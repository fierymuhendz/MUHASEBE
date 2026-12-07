/**
 * Cari, kasa ve banka modülleri için ortak istemci tarafı veri deposu (backend gelene kadar).
 * Cari işlemleri `CariHareket`, kasa işlemleri `KasaHareket` satırlarına dönüştürülür.
 * Kasadan yapılan cari tahsilat/ödeme ile carideki nakit tahsilat/ödeme aynı `islemId`
 * ile iki tarafa birden yazılır; böylece kasa ve cari ekstresi her zaman tutarlıdır.
 * Banka için de aynı kural geçerlidir: para yatırma/çekme kasa satırıyla, gelen/giden
 * havale cari tahsilat/ödeme fişiyle aynı `islemId`'yi taşır.
 * API bağlandığında
 * aynı giriş tipleri (`@muhasebe/shared`) istek gövdesi olarak gönderilecek.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  eksiGunSonu,
  firmaBul,
  type CekDurum,
  BANKA_ISLEM_ETIKET,
  BANKA_ISLEM_YON,
  BANKA_MASRAF_ETIKET,
  BSMV_ORANI,
  bsmvHesapla,
  ibanBicimle,
  ibanBos,
  ibanGecerli,
  type BankaHareket,
  type BankaHesabi,
  type BankaAcilisFisiGirisi,
  type BankaHesabiGirisi,
  type BankaIslemGirisi,
  type BankaIslemTuru,
  type BankaMasrafTuru,
  CARI_ISLEM_ETIKET,
  CARI_ISLEM_YON,
  VARSAYILAN_CARI_TUR_TANIMLARI,
  cariTurOneki,
  cariTurleriHatasi,
  type CariTurTanim,
  faturaHesapla,
  type CariAcilisFisiGirisi,
  type CariHareket,
  type CariIslemTuru,
  type CariKart,
  type CariTur,
  type Cek,
  type CekCikisGirisi,
  type CekGirisi,
  type DekontGirisi,
  type Fatura,
  type FaturaGirisi,
  faturaPerakendeMi,
  faturaIadeMi,
  faturaOdemeTipi,
  faturaTakipListesi,
  bakiyesiSifirCariler,
  type FaturaOdemeIsareti,
  type FaturaOdemeTipi,
  type Kasa,
  type KasaAcilisFisiGirisi,
  type KasaBankaIslemGirisi,
  type KasaCariIslemGirisi,
  type KasaCekIslemGirisi,
  type KasaGirisi,
  type KasaHareket,
  type KasaIslemTuru,
  type TahsilatOdemeGirisi,
  type BelgeKaydi,
  type SilinenKayit,
  type SilinenVeri,
  type SilmeHedefi,
  KASA_ISLEM_ETIKET,
  KASA_ISLEM_YON,
  FATURA_STOK_HAREKET,
  STOK_KOD_ONEK,
  faturaSatirHesapla,
  formatMiktar,
  formatMoney,
  miktarYuvarla,
  stokYuruyen,
  type StokDuzeltmeGirisi,
  type StokHareket,
  type StokRaporFiyati,
  type StokKart,
  type StokKartGirisi,
  type StokTur,
} from '@muhasebe/shared';
import { ORNEK_BANKA_HAREKETLERI, ORNEK_BANKA_HESAPLARI } from './bankaData';
import { ORNEK_CARILER, ORNEK_CEKLER, ORNEK_HAREKETLER, POS_HESAPLARI } from './cariData';
import { ORNEK_FATURALAR, PERAKENDE_CARI_HAREKETLERI, PERAKENDE_KASA_HAREKETLERI, PERAKENDE_STOK_HAREKETLERI } from './faturaData';
import { ORNEK_KASALAR, ORNEK_KASA_HAREKETLERI } from './kasaData';
import { ORNEK_STOKLAR, ORNEK_STOK_HAREKETLERI } from './stokData';
import { durumTamamla, veriOku, veriYaz } from './kalicilik';
import { BulutSenkron, type SenkronDurumu, type YilIslemi } from './bulutSenkron';
import { BULUT_MODU } from '@/lib/supabase';
import { useAuth } from '@/auth/AuthContext';
import { VARSAYILAN_FIRMA, type FirmaKimlik } from '@muhasebe/shared';
import { aktifFirma, useFirma } from './firma';
import { aktifYil, aktifYilAyarla, islemTarihi, yilDisiHatasi } from './calismaYili';
import { devirUygula, donemlereAyir, yeniYilDurumu, type DevirKaydi, type DevirSecimi, type Donemler } from './donemler';
import { zirvePaketiUygula, type ZirvePaket } from './zirveAktarim';
import { BOS_DURUM } from './bosDurum';
import { eksiBakiyeEngeli } from './bakiyeKontrol';
import { belgeSilmePlani, geriYuklemeEngeli, hedefIslemId, silmePlaniOlustur, sonBakiyeEngeli } from './silme';

export interface State {
  cariler: CariKart[];
  hareketler: CariHareket[];
  cekler: Cek[];
  kasalar: Kasa[];
  kasaHareketleri: KasaHareket[];
  bankaHesaplari: BankaHesabi[];
  bankaHareketleri: BankaHareket[];
  stoklar: StokKart[];
  stokHareketleri: StokHareket[];
  /** Fatura belgeleri (satırlar ve toplamlar); cari/kasa/stok satırlarıyla aynı islemId. */
  faturalar: Fatura[];
  /** Son Silinenler: silinen kayıtların tam kopyası, açıklama ve kim/ne zaman (en yeni başta). */
  silinenler: SilinenKayit[];
  /** İşlemlere eklenen belgelerin bilgisi (dosyalar `lib/belgeDeposu.ts` deposunda); aynı islemId. */
  belgeler: BelgeKaydi[];
  /** Vade takibi: faturalara düşülen ödeme işaretleri (kısmi/tam). Hareket oluşturmaz; `faturaId` ile bağlı. */
  faturaOdemeleri: FaturaOdemeIsareti[];
  /** Önceki çalışma yılından devredilen vadeli / açık hesap faturalar (yalnızca vade takibi; hareket yok). */
  devredenFaturalar: Fatura[];
  /** Bu yıla yapılan devirlerin özeti (tekrar devirde önceki devir bulunur). */
  devirler: DevirKaydi[];
  /** Cari türleri (Ayarlar → Cari türleri). Her yılda aynı liste tutulur; kaldırılan kullanımdaki tür `pasif` kalır. */
  cariTurleri: CariTurTanim[];
  /**
   * Genel Durum raporunda stoklara elle girilen birim fiyatlar (kimlik = stok kartı). Ayrı tabloda durur;
   * Zirve aktarımı stok kartlarını yenilese de bunlara dokunmaz.
   */
  stokRaporFiyatlari: StokRaporFiyati[];
}

export type Action =
  | { type: 'cari-kaydet'; cari: CariKart }
  /** Toplu işlem: seçilen kartların türünü değiştirir (kodlar aynı kalır; tekrar uygulanınca sonuç değişmez). */
  | { type: 'cari-tur-degistir'; cariIds: string[]; tur: CariTur }
  | { type: 'hareket-ekle'; hareketler: CariHareket[] }
  | { type: 'cek-kaydet'; cek: Cek }
  | { type: 'kasa-kaydet'; kasa: Kasa }
  | { type: 'banka-kaydet'; hesap: BankaHesabi }
  | { type: 'stok-kaydet'; stok: StokKart }
  | { type: 'sil'; kayit: SilinenKayit }
  /** Düzenleme: eski işlemin kayıtları çıkarılır, yeni işlemin aksiyonları aynı anda uygulanır. */
  | { type: 'duzenle'; veri: SilinenVeri; aksiyonlar: Action[] }
  | { type: 'geri-yukle'; id: string; kullanici: string; zaman: string }
  /** İşleme belge ekler (dosyalar önceden dosya deposuna yazılmış olmalı). */
  | { type: 'belge-ekle'; belgeler: BelgeKaydi[] }
  /** Vade takibi: faturaya ödeme işareti ekler / işareti geri alır (yalnızca takip, hareket yok). */
  | { type: 'odeme-isaretle'; isaret: FaturaOdemeIsareti }
  | { type: 'odeme-isareti-geri-al'; id: string }
  /** Cari türü listesini olduğu gibi yazar (tekrar uygulanınca sonuç değişmez). */
  | { type: 'cari-turleri'; turler: CariTurTanim[] }
  /** Raporda elle girilen stok birim fiyatını yazar ya da (null) kaldırır; tekrar uygulanınca sonuç değişmez. */
  | { type: 'stok-rapor-fiyati'; stokId: string; fiyat: StokRaporFiyati | null }
  /** Tek işlemin tüm satırlarını (cari + kasa + banka + stok + çek durumu) birlikte yazar. */
  /** Zirve'den içe aktarma: aynı carilerin önceki Zirve kayıtlarını yenileriyle değiştirir (bkz. zirveAktarim.ts). */
  | { type: 'zirve-aktar'; paket: ZirvePaket }
  | {
      type: 'toplu';
      hareketler?: CariHareket[];
      kasaHareketleri?: KasaHareket[];
      bankaHareketleri?: BankaHareket[];
      stokHareketleri?: StokHareket[];
      cek?: Cek;
      /**
       * Çekin işlemden önceki durumu (yeni çekte null). Bulutta başka bir cihaz bu arada çeki başka bir işlemde
       * kullandıysa (ör. biri tahsil ederken diğeri ciro etti) aksiyon uygulanmaz.
       */
      cekOnceki?: CekDurum | null;
      fatura?: Fatura;
    };

const formatTarihKisa = (t: string) => t.split('-').reverse().join('.');
const upsert = <T extends { id: string }>(list: T[], x: T) => (list.some((y) => y.id === x.id) ? list.map((y) => (y.id === x.id ? x : y)) : [...list, x]);
const cikar = <T extends { id: string }>(list: T[], sil: T[] | undefined) => {
  if (!sil?.length) return list;
  const ids = new Set(sil.map((x) => x.id));
  return list.filter((x) => !ids.has(x.id));
};
const ekle = <T extends { id: string }>(list: T[], geri: T[] | undefined) => (geri?.length ? [...cikar(list, geri), ...geri] : list);
/** Varsayılan kalmadıysa ilk aktif kaydı varsayılan yapar. */
const varsayilanTamamla = <T extends { varsayilan: boolean; aktif: boolean }>(list: T[]) => {
  if (!list.length || list.some((x) => x.varsayilan)) return list;
  const i = Math.max(0, list.findIndex((x) => x.aktif));
  return list.map((x, j) => (j === i ? { ...x, varsayilan: true } : x));
};

/** Silinen/düzenlenen kayıtları depodan çıkarır (çek durumlarını `sonra` haline getirir). */
function kayitlariCikar(state: State, v: SilinenVeri): State {
  let cekler = state.cekler;
  for (const d of v.cekler ?? []) cekler = d.sonra ? upsert(cekler, d.sonra) : cekler.filter((c) => c.id !== d.once.id);
  return {
    ...state,
    hareketler: cikar(state.hareketler, v.hareketler),
    kasaHareketleri: cikar(state.kasaHareketleri, v.kasaHareketleri),
    bankaHareketleri: cikar(state.bankaHareketleri, v.bankaHareketleri),
    stokHareketleri: cikar(state.stokHareketleri, v.stokHareketleri),
    faturalar: cikar(state.faturalar, v.faturalar),
    cekler,
    cariler: cikar(state.cariler, v.cariler),
    kasalar: varsayilanTamamla(cikar(state.kasalar, v.kasalar)),
    bankaHesaplari: varsayilanTamamla(cikar(state.bankaHesaplari, v.bankaHesaplari)),
    stoklar: cikar(state.stoklar, v.stoklar),
    belgeler: cikar(state.belgeler, v.belgeler),
  };
}

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'cari-kaydet': {
      const exists = state.cariler.some((c) => c.id === action.cari.id);
      return {
        ...state,
        cariler: exists ? state.cariler.map((c) => (c.id === action.cari.id ? action.cari : c)) : [...state.cariler, action.cari],
      };
    }
    case 'cari-tur-degistir': {
      const ids = new Set(action.cariIds);
      return { ...state, cariler: state.cariler.map((c) => (ids.has(c.id) && c.tur !== action.tur ? { ...c, tur: action.tur } : c)) };
    }
    // Ekleyen aksiyonlar kimliğe göre tekrarsızdır: bulutta kaydedilemeden kalan aksiyon sayfa yenilenince
    // güncel verinin üzerine yeniden uygulanabilir (zaten yazılmışsa ikinci kez eklenmez).
    case 'hareket-ekle':
      return { ...state, hareketler: ekle(state.hareketler, action.hareketler) };
    case 'cari-turleri':
      return { ...state, cariTurleri: action.turler };
    case 'stok-rapor-fiyati': {
      const digerleri = (state.stokRaporFiyatlari ?? []).filter((x) => x.id !== action.stokId);
      return { ...state, stokRaporFiyatlari: action.fiyat ? [...digerleri, { ...action.fiyat, id: action.stokId }] : digerleri };
    }
    case 'cek-kaydet': {
      const exists = state.cekler.some((c) => c.id === action.cek.id);
      return {
        ...state,
        cekler: exists ? state.cekler.map((c) => (c.id === action.cek.id ? action.cek : c)) : [...state.cekler, action.cek],
      };
    }
    case 'kasa-kaydet': {
      // Varsayılan kasa tektir.
      const digerleri = action.kasa.varsayilan ? state.kasalar.map((k) => ({ ...k, varsayilan: false })) : state.kasalar;
      return { ...state, kasalar: upsert(digerleri, action.kasa) };
    }
    case 'banka-kaydet': {
      const digerleri = action.hesap.varsayilan ? state.bankaHesaplari.map((b) => ({ ...b, varsayilan: false })) : state.bankaHesaplari;
      return { ...state, bankaHesaplari: upsert(digerleri, action.hesap) };
    }
    case 'stok-kaydet':
      return { ...state, stoklar: upsert(state.stoklar, action.stok) };
    case 'sil': {
      // İşlem silmede bu arada başka bir cihazda düzenlenmiş (yeni satır kimlikli) satırlar da gider.
      const ids = action.kayit.tur === 'islem' ? duzenlenenIslemler(action.kayit.veri) : new Set<string>();
      const ayni = (x: { islemId?: string }) => !!x.islemId && ids.has(x.islemId);
      const temiz = kayitlariCikar(state, action.kayit.veri);
      const kalan: State = ids.size
        ? {
            ...temiz,
            hareketler: temiz.hareketler.filter((x) => !ayni(x)),
            kasaHareketleri: temiz.kasaHareketleri.filter((x) => !ayni(x)),
            bankaHareketleri: temiz.bankaHareketleri.filter((x) => !ayni(x)),
            stokHareketleri: temiz.stokHareketleri.filter((x) => !ayni(x)),
            faturalar: temiz.faturalar.filter((x) => !ayni(x)),
          }
        : temiz;
      return { ...kalan, silinenler: [action.kayit, ...state.silinenler.filter((x) => x.id !== action.kayit.id)] };
    }
    case 'duzenle': {
      // Eski satırlar yalnızca kimliğe göre değil işlem kimliğine göre de çıkarılır: iki kişi aynı işlemi aynı anda
      // düzenlerse (bulutta biri diğerinin üzerine yeniden uygulanır) satırlar çiftlenmez, son düzenleme geçerli olur.
      // İşlem bu arada silinmişse düzenleme uygulanmaz (silinen işlem geri gelmez).
      const ids = duzenlenenIslemler(action.veri);
      if (ids.size && !islemVar(state, ids)) return state;
      const ayni = (x: { islemId?: string }) => !!x.islemId && ids.has(x.islemId);
      const temiz = kayitlariCikar(state, { ...action.veri, belgeler: undefined });
      const haric: State = {
        ...temiz,
        hareketler: temiz.hareketler.filter((x) => !ayni(x)),
        kasaHareketleri: temiz.kasaHareketleri.filter((x) => !ayni(x)),
        bankaHareketleri: temiz.bankaHareketleri.filter((x) => !ayni(x)),
        stokHareketleri: temiz.stokHareketleri.filter((x) => !ayni(x)),
        faturalar: temiz.faturalar.filter((x) => !ayni(x)),
      };
      // Belgeler işleme (islemId korunur) bağlı kalır; düzenleme onları silmez.
      return action.aksiyonlar.reduce(reducer, haric);
    }
    case 'odeme-isaretle':
      return { ...state, faturaOdemeleri: ekle(state.faturaOdemeleri, [action.isaret]) };
    case 'odeme-isareti-geri-al':
      return { ...state, faturaOdemeleri: state.faturaOdemeleri.filter((x) => x.id !== action.id) };
    case 'belge-ekle':
      return { ...state, belgeler: [...cikar(state.belgeler, action.belgeler), ...action.belgeler] };
    case 'geri-yukle': {
      const k = state.silinenler.find((x) => x.id === action.id);
      if (!k || k.geriYukleme) return state;
      const v = k.veri;
      let cekler = state.cekler;
      for (const d of v.cekler ?? []) cekler = upsert(cekler, d.once);
      // Geri gelen kasa/banka kartı varsayılan olarak dönmez (mevcut varsayılan korunur).
      const varsayilansiz = <T extends { varsayilan: boolean }>(xs: T[] | undefined) => xs?.map((x) => ({ ...x, varsayilan: false }));
      return {
        ...state,
        hareketler: ekle(state.hareketler, v.hareketler),
        kasaHareketleri: ekle(state.kasaHareketleri, v.kasaHareketleri),
        bankaHareketleri: ekle(state.bankaHareketleri, v.bankaHareketleri),
        stokHareketleri: ekle(state.stokHareketleri, v.stokHareketleri),
        faturalar: ekle(state.faturalar, v.faturalar),
        cekler,
        cariler: ekle(state.cariler, v.cariler),
        kasalar: varsayilanTamamla(ekle(state.kasalar, varsayilansiz(v.kasalar))),
        bankaHesaplari: varsayilanTamamla(ekle(state.bankaHesaplari, varsayilansiz(v.bankaHesaplari))),
        stoklar: ekle(state.stoklar, v.stoklar),
        belgeler: ekle(state.belgeler, v.belgeler),
        silinenler: state.silinenler.map((x) => (x.id === k.id ? { ...x, geriYukleme: { kullanici: action.kullanici, zaman: action.zaman } } : x)),
      };
    }
    case 'zirve-aktar':
      return zirvePaketiUygula(state, action.paket);
    case 'toplu': {
      if (action.cek && action.cekOnceki !== undefined && cekCakisiyor(state, action.cek, action.cekOnceki)) return state;
      return {
        ...state,
        hareketler: ekle(state.hareketler, action.hareketler),
        kasaHareketleri: ekle(state.kasaHareketleri, action.kasaHareketleri),
        bankaHareketleri: ekle(state.bankaHareketleri, action.bankaHareketleri),
        stokHareketleri: ekle(state.stokHareketleri, action.stokHareketleri),
        cekler: action.cek ? upsert(state.cekler, action.cek) : state.cekler,
        faturalar: action.fatura ? upsert(state.faturalar, action.fatura) : state.faturalar,
      };
    }
  }
}

/** Çek bu arada başka bir işlemle değişmiş mi? (Aksiyon zaten uygulanmışsa — durum hedefteyse — çakışma değildir.) */
function cekCakisiyor(state: State, cek: Cek, onceki: CekDurum | null): boolean {
  const simdiki = state.cekler.find((c) => c.id === cek.id)?.durum ?? null;
  return simdiki !== onceki && simdiki !== cek.durum;
}

/** Düzenlenen işlemin kimlikleri (eski satırlardan). */
function duzenlenenIslemler(v: SilinenVeri): Set<string> {
  const ids = new Set<string>();
  for (const x of [...(v.hareketler ?? []), ...(v.kasaHareketleri ?? []), ...(v.bankaHareketleri ?? []), ...(v.stokHareketleri ?? []), ...(v.faturalar ?? [])]) {
    if (x.islemId) ids.add(x.islemId);
  }
  return ids;
}

/** İşlemin depoda hâlâ satırı var mı (bu arada silinmiş olabilir). */
function islemVar(state: State, ids: Set<string>): boolean {
  const var_ = (x: { islemId?: string }) => !!x.islemId && ids.has(x.islemId);
  return (
    state.hareketler.some(var_) ||
    state.kasaHareketleri.some(var_) ||
    state.bankaHareketleri.some(var_) ||
    state.stokHareketleri.some(var_) ||
    state.faturalar.some(var_)
  );
}

/**
 * Bulutta başka bir cihazın yazışından sonra yeniden uygulanan aksiyonun denetimi (bkz. bulutSenkron.ts):
 * düzenlenen işlem bu arada silinmişse, çek başka bir işlemde kullanılmışsa ya da kasa/banka eksiye düşüyorsa
 * aksiyon uygulanmaz.
 */
export function yenidenDogrula(once: State | undefined, sonra: State, aksiyon: unknown): string | null {
  if (!once) return null;
  const a = aksiyon as Action;
  if (a.type === 'duzenle') {
    const ids = duzenlenenIslemler(a.veri);
    if (ids.size && !islemVar(once, ids)) return 'Düzenlediğiniz işlem bu arada başka bir kullanıcı tarafından silinmiş.';
  }
  const topluCek = (x: Action): string | null =>
    x.type === 'toplu' && x.cek && x.cekOnceki !== undefined && cekCakisiyor(once, x.cek, x.cekOnceki)
      ? `Çek (No ${x.cek.cekNo}) bu arada başka bir işlemde kullanılmış.`
      : null;
  const cekHatasi = a.type === 'duzenle' ? null : topluCek(a);
  if (cekHatasi) return cekHatasi;
  return eksiBakiyeEngeli(once, sonra) ?? null;
}

/** Yalnızca kasada doğan işlemlerin belge önekleri (cari tahsilat/ödeme TF/OF kullanır). */
/** Perakende kasa satırları fatura numarasını (PSF/PSIF) taşır. */
export const KASA_BELGE_ONEK: Record<Exclude<KasaIslemTuru, 'cari-tahsilat' | 'cari-odeme' | 'perakende-satis' | 'perakende-iade'>, string> = {
  devir: 'DVR',
  'bankaya-yatirilan': 'BY',
  'bankadan-cekilen': 'BC',
  'cek-tahsilat': 'CT',
  'cek-odeme': 'CO',
  'diger-giris': 'DG',
  'diger-cikis': 'DC',
};

/** Banka işlemi belge serileri. Para yatırma/çekme kasa ile ortak (BY/BC), havaleler cari fiş serisini (TF/OF) kullanır. */
export type BankaBelgeTuru = 'para-yatirma' | 'para-cekme' | 'virman' | 'gelen-havale' | 'giden-havale' | 'masraf';
const BANKA_BELGE_ONEK: Record<'virman' | 'masraf', string> = { virman: 'VR', masraf: 'BM' };

/** Aynı önekteki en büyük sıra + 1 (örn. BY-2026-0002). */
function sonrakiSeri(onek: string, ...listeler: { belgeNo: string }[][]) {
  let max = 0;
  for (const liste of listeler) for (const h of liste) if (h.belgeNo.startsWith(onek)) max = Math.max(max, Number(h.belgeNo.slice(onek.length)) || 0);
  return `${onek}${String(max + 1).padStart(4, '0')}`;
}

export const BELGE_ONEK: Record<CariIslemTuru, string> = {
  devir: 'DVR',
  tahsilat: 'TF',
  odeme: 'OF',
  'borc-dekontu': 'BD',
  'alacak-dekontu': 'AD',
  'satis-faturasi': 'SF',
  'alis-faturasi': 'AF',
  'satis-iade-faturasi': 'SIF',
  'alis-iade-faturasi': 'AIF',
  'mustahsil-makbuzu': 'MM',
  'perakende-satis-faturasi': 'PSF',
  'perakende-satis-iade-faturasi': 'PSIF',
  'cek-giris': 'CG',
  'cek-cikis': 'CC',
};

const cariAdiKisa = (c: Pick<CariKart, 'ad' | 'soyad'>) => (c.soyad ? `${c.ad} ${c.soyad}` : c.ad);

let seq = 0;
/** İşlem tarihi seçili çalışma yılının dışındaysa hata fırlatır (vade tarihleri kontrol edilmez). */
function yilKontrol(tarih: string | undefined) {
  const h = yilDisiHatasi(tarih);
  if (h) throw new Error(h);
}

/** Bir aksiyonun yazdığı işlem tarihleri (çek ve fatura vadeleri hariç). */
function aksiyonTarihleri(a: Action): string[] {
  switch (a.type) {
    case 'toplu':
      return [
        ...(a.hareketler ?? []).map((x) => x.tarih),
        ...(a.kasaHareketleri ?? []).map((x) => x.tarih),
        ...(a.bankaHareketleri ?? []).map((x) => x.tarih),
        ...(a.stokHareketleri ?? []).map((x) => x.tarih),
        ...(a.fatura ? [a.fatura.tarih] : []),
      ];
    case 'hareket-ekle':
      return a.hareketler.map((x) => x.tarih);
    case 'odeme-isaretle':
      return [a.isaret.tarih];
    case 'zirve-aktar':
      return [
        ...a.paket.hareketler.map((x) => x.tarih),
        ...a.paket.faturalar.map((x) => x.tarih),
        ...(a.paket.kasaHareketleri ?? []).map((x) => x.tarih),
        ...(a.paket.bankaHareketleri ?? []).map((x) => x.tarih),
        ...(a.paket.stokHareketleri ?? []).map((x) => x.tarih),
      ];
    case 'duzenle':
      return a.aksiyonlar.flatMap(aksiyonTarihleri);
    default:
      return [];
  }
}

const yeniId = (p: string) => `${p}-${Date.now().toString(36)}-${(seq++).toString(36)}`;

/** Tek ayaklı hareket (yönü işlem türünden gelir). */
function tekAyak(
  base: { cariId: string; tarih: string; belgeNo: string; aciklama: string; vadeTarihi?: string; karsiCariId?: string },
  islemTuru: CariIslemTuru,
  tutar: number,
  islemId: string,
  yon = CARI_ISLEM_YON[islemTuru],
): CariHareket {
  return {
    id: yeniId('h'),
    islemId,
    islemTuru,
    cariId: base.cariId,
    tarih: base.tarih,
    vadeTarihi: base.vadeTarihi,
    belgeNo: base.belgeNo,
    aciklama: base.aciklama || CARI_ISLEM_ETIKET[islemTuru],
    karsiCariId: base.karsiCariId,
    borc: yon === 'borc' ? tutar : 0,
    alacak: yon === 'alacak' ? tutar : 0,
  };
}

/**
 * VITE_BOS_VERI=true ise (test/demo yayını) uygulama örnek veriler olmadan açılır ve girilen veriler tarayıcıda
 * kalıcı saklanır (her çalışma yılı ayrı). İlk açılışta yalnızca varsayılan "Merkez Kasa" (bakiyesiz) vardır.
 */
export const BOS_VERI = import.meta.env.VITE_BOS_VERI === 'true' || BULUT_MODU;

const ORNEK_DURUM: State = {
  cariler: ORNEK_CARILER,
  hareketler: [...ORNEK_HAREKETLER, ...PERAKENDE_CARI_HAREKETLERI],
  cekler: ORNEK_CEKLER,
  kasalar: ORNEK_KASALAR,
  kasaHareketleri: [...ORNEK_KASA_HAREKETLERI, ...PERAKENDE_KASA_HAREKETLERI],
  bankaHesaplari: ORNEK_BANKA_HESAPLARI,
  bankaHareketleri: ORNEK_BANKA_HAREKETLERI,
  stoklar: ORNEK_STOKLAR,
  stokHareketleri: [...ORNEK_STOK_HAREKETLERI, ...PERAKENDE_STOK_HAREKETLERI],
  // Örnek veride ileri vadeli faturalar "vadeli", diğerleri açık hesap sayılır (perakende peşin = kasalı).
  faturalar: ORNEK_FATURALAR.map((f) => ({
    ...f,
    odemeTipi: faturaIadeMi(f.tur) ? undefined : faturaPerakendeMi(f.tur) && f.kasaId ? 'pesin' : f.vadeTarihi && f.vadeTarihi > f.tarih ? 'vadeli' : 'acik-hesap',
  })),
  silinenler: [],
  belgeler: [],
  faturaOdemeleri: [],
  devredenFaturalar: [],
  devirler: [],
  cariTurleri: VARSAYILAN_CARI_TUR_TANIMLARI,
  stokRaporFiyatlari: [],
};


/** Depo arayüzü: verilen duruma göre okuma yardımcıları ve kayıt fonksiyonları (yazmalar `dispatch` ile). */
function apiOlustur(state: State, dispatch: (a: Action) => void) {
  /** Bakiyesi sıfır olan cariler: açık faturaları vade takibinde otomatik kapanmış sayılır (tembel hesaplanır). */
  let kapaliCarilerOnbellek: Set<string> | undefined;
  const kapaliCariler = () => (kapaliCarilerOnbellek ??= bakiyesiSifirCariler(state.hareketler));
  {
    const cariById = (id: string | undefined) => state.cariler.find((c) => c.id === id);

    /** Örn. TF-2026-0189: aynı önek ve yıldaki en büyük sıra + 1. */
    const sonrakiBelgeNo = (tur: CariIslemTuru, tarih = islemTarihi()) => {
      const yil = tarih.slice(0, 4);
      const onek = `${BELGE_ONEK[tur]}-${yil}-`;
      let max = 0;
      // Carisiz perakende faturalar cari hareketi oluşturmadığından fatura belgeleri de taranır.
      for (const h of [...state.hareketler, ...state.faturalar]) {
        if (h.belgeNo.startsWith(onek)) max = Math.max(max, Number(h.belgeNo.slice(onek.length)) || 0);
      }
      return `${onek}${String(max + 1).padStart(4, '0')}`;
    };

    const sonrakiCariKod = (tur: CariTur) => {
      const onek = `${cariTurOneki(state.cariTurleri, tur)}-`;
      let max = 0;
      for (const c of state.cariler) if (c.kod.startsWith(onek)) max = Math.max(max, Number(c.kod.slice(onek.length)) || 0);
      return `${onek}${String(max + 1).padStart(4, '0')}`;
    };

    /** Açılış fişlerinde ortak doğrulama. */
    const acilisKontrol = (g: { tarih: string; belgeNo: string; tutar: number }) => {
      if (!(g.tutar > 0)) throw new Error('Tutar sıfırdan büyük olmalı.');
      if (!g.belgeNo.trim()) throw new Error('Fiş no zorunlu.');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(g.tarih)) throw new Error('Geçerli bir tarih girin.');
      yilKontrol(g.tarih);
    };

    const kasaById = (id: string | undefined) => state.kasalar.find((k) => k.id === id);
    const kasaBakiyesi = (kasaId: string) => state.kasaHareketleri.reduce((t, h) => (h.kasaId === kasaId ? t + h.giris - h.cikis : t), 0);

    /** Kasa satırı oluşturur; çıkışta kasa bakiyesi eksiye düşemez. */
    const kasaSatiri = (
      base: { kasaId: string; tarih: string; belgeNo: string; aciklama: string; cariId?: string; bankaHesapId?: string; cekId?: string },
      islemTuru: KasaIslemTuru,
      tutar: number,
      islemId: string,
    ): KasaHareket => {
      const kasa = kasaById(base.kasaId);
      if (!kasa) throw new Error('Kasa seçilmelidir.');
      if (!(tutar > 0)) throw new Error('Tutar sıfırdan büyük olmalı.');
      const yon = KASA_ISLEM_YON[islemTuru];
      if (yon === 'cikis') {
        if (tutar > kasaBakiyesi(kasa.id)) {
          throw new Error(`${kasa.ad} bakiyesi yetersiz (mevcut ${formatMoney(kasaBakiyesi(kasa.id))}). Kasa eksi bakiye veremez.`);
        }
        // Tarih sırası: sonradan gelen parayla geçmiş tarihli ödeme yapılamaz.
        const satirlar = state.kasaHareketleri.filter((h) => h.kasaId === kasa.id);
        const e = eksiGunSonu(satirlar, [...satirlar, { tarih: base.tarih, giris: 0, cikis: tutar }]);
        if (e) throw new Error(`${kasa.ad} ${formatTarihKisa(e.tarih)} tarihinde eksi bakiyeye düşer (${formatMoney(e.bakiye)}). O tarihte kasada yeterli para yok; kasa hiçbir gün eksi bakiye veremez.`);
      }
      return {
        id: yeniId('kh'),
        islemId,
        islemTuru,
        kasaId: kasa.id,
        tarih: base.tarih,
        belgeNo: base.belgeNo,
        aciklama: base.aciklama || KASA_ISLEM_ETIKET[islemTuru],
        cariId: base.cariId,
        bankaHesapId: base.bankaHesapId,
        cekId: base.cekId,
        giris: yon === 'giris' ? tutar : 0,
        cikis: yon === 'cikis' ? tutar : 0,
      };
    };

    const bankaById = (id: string | undefined) => state.bankaHesaplari.find((b) => b.id === id);
    const bankaBakiyesi = (id: string) => state.bankaHareketleri.reduce((t, h) => (h.bankaHesapId === id ? t + h.giris - h.cikis : t), 0);

    /** IBAN isteğe bağlıdır: boşsa undefined döner; doluysa geçerli ve başka hesapta kullanılmamış olmalıdır. */
    const ibanKontrol = (girilen: string | undefined, haricId?: string) => {
      if (ibanBos(girilen)) return undefined;
      if (!ibanGecerli(girilen!)) throw new Error('Geçerli bir TR IBAN girin (TR + 24 hane) ya da alanı boş bırakın.');
      const iban = ibanBicimle(girilen!);
      if (state.bankaHesaplari.some((b) => b.id !== haricId && !ibanBos(b.iban) && ibanBicimle(b.iban!) === iban)) throw new Error('Bu IBAN ile kayıtlı bir hesap zaten var.');
      return iban;
    };

    /** Banka satırı oluşturur (bakiye kontrolü `bankaBakiyeKontrol` ile işlem bazında yapılır). */
    const bankaSatiri = (
      base: { bankaHesapId: string; tarih: string; belgeNo: string; aciklama: string; kasaId?: string; cariId?: string; karsiBankaHesapId?: string; masrafTuru?: BankaMasrafTuru },
      islemTuru: BankaIslemTuru,
      tutar: number,
      islemId: string,
    ): BankaHareket => {
      const hesap = bankaById(base.bankaHesapId);
      if (!hesap) throw new Error('Banka hesabı seçilmelidir.');
      if (!(tutar > 0)) throw new Error('Tutar sıfırdan büyük olmalı.');
      const yon = BANKA_ISLEM_YON[islemTuru];
      return {
        id: yeniId('bh'),
        islemId,
        islemTuru,
        bankaHesapId: hesap.id,
        tarih: base.tarih,
        belgeNo: base.belgeNo,
        aciklama: base.aciklama || BANKA_ISLEM_ETIKET[islemTuru],
        kasaId: base.kasaId,
        cariId: base.cariId,
        karsiBankaHesapId: base.karsiBankaHesapId,
        masrafTuru: base.masrafTuru,
        giris: yon === 'giris' ? tutar : 0,
        cikis: yon === 'cikis' ? tutar : 0,
      };
    };

    /** Bir işlemin tüm banka satırları yazıldıktan sonra hiçbir hesap eksiye düşemez. */
    const bankaBakiyeKontrol = (satirlar: BankaHareket[]) => {
      const fark = new Map<string, number>();
      for (const s of satirlar) fark.set(s.bankaHesapId, (fark.get(s.bankaHesapId) ?? 0) + s.giris - s.cikis);
      for (const [id, f] of fark) {
        const mevcut = bankaBakiyesi(id);
        if (mevcut + f < 0) throw new Error(`${bankaById(id)?.ad ?? 'Banka'} bakiyesi yetersiz (mevcut ${formatMoney(mevcut)}). Vadesiz hesap eksi bakiye veremez.`);
        const eski = state.bankaHareketleri.filter((h) => h.bankaHesapId === id);
        const e = eksiGunSonu(eski, [...eski, ...satirlar.filter((x) => x.bankaHesapId === id)]);
        if (e) throw new Error(`${bankaById(id)?.ad ?? 'Banka'} ${formatTarihKisa(e.tarih)} tarihinde eksi bakiyeye düşer (${formatMoney(e.bakiye)}). Vadesiz hesap hiçbir gün eksi bakiye veremez.`);
      }
    };

    /** Masraf + isteğe bağlı BSMV satırları (aynı işleme bağlı). */
    const masrafSatirlari = (
      base: { bankaHesapId: string; tarih: string; belgeNo: string },
      masrafTuru: BankaMasrafTuru,
      tutar: number,
      bsmv: boolean | undefined,
      islemId: string,
      aciklama = BANKA_MASRAF_ETIKET[masrafTuru],
    ) => {
      const satirlar = [bankaSatiri({ ...base, aciklama, masrafTuru }, 'masraf', tutar, islemId)];
      const vergi = bsmv ? bsmvHesapla(tutar) : 0;
      if (vergi > 0) satirlar.push(bankaSatiri({ ...base, aciklama: `BSMV (%${BSMV_ORANI})`, masrafTuru: 'bsmv' }, 'masraf', vergi, islemId));
      return satirlar;
    };

    /** Kasa ↔ banka: aynı belge ve islemId ile kasa ve banka satırı birlikte yazılır. */
    const kasaBankaTransfer = (g: { kasaId: string; bankaHesapId: string; tarih: string; belgeNo: string; tutar: number; aciklama: string }, yatirma: boolean) => {
      const banka = bankaById(g.bankaHesapId);
      if (!banka) throw new Error('Banka hesabı seçilmelidir.');
      const kasa = kasaById(g.kasaId);
      if (!kasa) throw new Error('Kasa seçilmelidir.');
      const islemId = yeniId('i');
      const kasaTur: KasaIslemTuru = yatirma ? 'bankaya-yatirilan' : 'bankadan-cekilen';
      const kasaAciklama = g.aciklama || `${KASA_ISLEM_ETIKET[kasaTur]} · ${banka.banka}`;
      const bankaAciklama = g.aciklama || `${yatirma ? 'Kasadan yatırılan' : 'Kasaya çekilen'} · ${kasa.ad}`;
      const kasaSatir = kasaSatiri({ ...g, aciklama: kasaAciklama }, kasaTur, g.tutar, islemId);
      const bankaSatir = bankaSatiri({ ...g, aciklama: bankaAciklama }, yatirma ? 'para-yatirma' : 'para-cekme', g.tutar, islemId);
      bankaBakiyeKontrol([bankaSatir]);
      dispatch({ type: 'toplu', kasaHareketleri: [kasaSatir], bankaHareketleri: [bankaSatir] });
    };

    /* ----------------------------- Stok ----------------------------- */
    const stokById = (id: string | undefined) => state.stoklar.find((x) => x.id === id);
    /** Her stok kartı için yürüyen kalan / ortalama maliyet / değer (hareketli ağırlıklı ortalama). */
    const stokHesaplari = new Map<string, ReturnType<typeof stokYuruyen>>();
    {
      const grup = new Map<string, StokHareket[]>();
      for (const h of state.stokHareketleri) grup.set(h.stokId, [...(grup.get(h.stokId) ?? []), h]);
      for (const st of state.stoklar) stokHesaplari.set(st.id, stokYuruyen(grup.get(st.id) ?? [], st.alisFiyati));
    }
    const stokHesabi = (id: string) => stokHesaplari.get(id) ?? stokYuruyen([]);

    /** Fatura satırlarından stok hareketleri (hizmet kartları ve stoksuz satırlar hariç). */
    const faturaStokSatirlari = (g: FaturaGirisi, islemId: string): StokHareket[] =>
      g.satirlar.flatMap((s) => {
        const stok = stokById(s.stokId);
        if (!stok || stok.tur === 'hizmet' || !(s.miktar > 0)) return [];
        const net = faturaSatirHesapla(s).net;
        return [
          {
            id: yeniId('sh'),
            stokId: stok.id,
            tarih: g.tarih,
            belgeNo: g.belgeNo,
            hareketTuru: FATURA_STOK_HAREKET[g.tur],
            miktar: miktarYuvarla(s.miktar),
            birimFiyat: Math.round(net / s.miktar),
            tutar: net,
            cariId: g.cariId,
            islemId,
            aciklama: g.aciklama || (g.iadeFaturaNo ? `${CARI_ISLEM_ETIKET[g.tur]} (${g.iadeFaturaNo})` : CARI_ISLEM_ETIKET[g.tur]),
          },
        ];
      });

    return {
      ...state,
      posHesaplari: POS_HESAPLARI,
      kasaById,
      kasaBakiyesi,
      varsayilanKasa: state.kasalar.find((k) => k.varsayilan && k.aktif) ?? state.kasalar[0],
      kasaHareketleriOf: (kasaId: string) => state.kasaHareketleri.filter((h) => h.kasaId === kasaId),

      /** Açılış fişi no (örn. DVR-2026-0001); seri modül bazındadır. */
      sonrakiAcilisBelgeNo(modul: 'cari' | 'kasa' | 'banka', tarih = islemTarihi()) {
        const onek = `DVR-${tarih.slice(0, 4)}-`;
        return sonrakiSeri(onek, modul === 'cari' ? state.hareketler : modul === 'kasa' ? state.kasaHareketleri : state.bankaHareketleri);
      },

      /** Kasa işlemi belge no: cari tahsilat/ödemede TF/OF serisi, diğerlerinde kasa serisi. */
      sonrakiKasaBelgeNo(tur: KasaIslemTuru, tarih = islemTarihi()) {
        if (tur === 'cari-tahsilat') return sonrakiBelgeNo('tahsilat', tarih);
        if (tur === 'cari-odeme') return sonrakiBelgeNo('odeme', tarih);
        if (tur === 'perakende-satis') return sonrakiBelgeNo('perakende-satis-faturasi', tarih);
        if (tur === 'perakende-iade') return sonrakiBelgeNo('perakende-satis-iade-faturasi', tarih);
        return sonrakiSeri(`${KASA_BELGE_ONEK[tur]}-${tarih.slice(0, 4)}-`, state.kasaHareketleri, state.bankaHareketleri);
      },

      sonrakiKasaKod() {
        let max = 0;
        for (const k of state.kasalar) if (k.kod.startsWith('KASA-')) max = Math.max(max, Number(k.kod.slice(5)) || 0);
        return `KASA-${String(max + 1).padStart(2, '0')}`;
      },

      kasaKaydet(g: KasaGirisi) {
        if (g.acilisBakiyesi && g.acilisBakiyesi > 0) yilKontrol(g.acilisTarihi);
        if (!g.ad.trim()) throw new Error('Kasa adı zorunlu.');
        if (state.kasalar.some((k) => k.kod === g.kod)) throw new Error('Bu kasa kodu zaten kullanılıyor.');
        const kasa: Kasa = {
          id: yeniId('kasa'),
          kod: g.kod,
          ad: g.ad.trim(),
          aciklama: g.aciklama,
          paraBirimi: 'TRY',
          varsayilan: !!g.varsayilan,
          aktif: true,
          olusturma: g.acilisTarihi ?? islemTarihi(),
        };
        dispatch({ type: 'kasa-kaydet', kasa });
        if (g.acilisBakiyesi && g.acilisBakiyesi > 0) {
          const tarih = g.acilisTarihi ?? kasa.olusturma;
          dispatch({
            type: 'toplu',
            kasaHareketleri: [
              { id: yeniId('kh'), islemId: yeniId('i'), islemTuru: 'devir', kasaId: kasa.id, tarih, belgeNo: `DVR-${tarih.slice(0, 4)}`, aciklama: 'Açılış bakiyesi', giris: g.acilisBakiyesi, cikis: 0 },
            ],
          });
        }
        return kasa;
      },

      /** Kasa kartını günceller (kod, ad, açıklama, varsayılan). Hareketler değişmez. */
      kasaGuncelle(id: string, g: { kod: string; ad: string; aciklama?: string; varsayilan?: boolean }) {
        const eski = kasaById(id);
        if (!eski) throw new Error('Kasa bulunamadı.');
        if (!g.ad.trim()) throw new Error('Kasa adı zorunlu.');
        if (state.kasalar.some((k) => k.kod === g.kod && k.id !== id)) throw new Error('Bu kasa kodu zaten kullanılıyor.');
        const kasa: Kasa = { ...eski, kod: g.kod, ad: g.ad.trim(), aciklama: g.aciklama, varsayilan: !!g.varsayilan || (eski.varsayilan && !g.varsayilan && !state.kasalar.some((k) => k.id !== id && k.varsayilan)) };
        dispatch({ type: 'kasa-kaydet', kasa });
        return kasa;
      },

      /**
       * Kasa açılış fişi: yalnızca bu kasaya "devir" girişi yazar. Karşı hesap (cari/banka) yoktur;
       * kasa defterinde ve raporlarda açılış/devir olarak görünür, nakit akışına ve gelir-gidere girmez.
       */
      kasaAcilisFisiKaydet(g: KasaAcilisFisiGirisi) {
        acilisKontrol(g);
        dispatch({ type: 'toplu', kasaHareketleri: [kasaSatiri({ ...g, aciklama: g.aciklama || 'Açılış fişi' }, 'devir', g.tutar, yeniId('i'))] });
      },

      /** Kasadan cari tahsilat/ödeme: kasa satırı + cari ekstresine tahsilat/ödeme fişi. */
      kasaCariIslemKaydet(g: KasaCariIslemGirisi) {
        const cari = cariById(g.cariId);
        if (!cari) throw new Error('Cari kart seçilmelidir.');
        const islemId = yeniId('i');
        const kasa = kasaById(g.kasaId);
        const cariTur = g.tur === 'cari-tahsilat' ? 'tahsilat' : 'odeme';
        const kasaSatir = kasaSatiri(g, g.tur, g.tutar, islemId);
        const cariAciklama = g.aciklama || `${g.tur === 'cari-tahsilat' ? 'Nakit tahsilat' : 'Nakit ödeme'} · ${kasa?.ad ?? ''}`;
        dispatch({
          type: 'toplu',
          kasaHareketleri: [kasaSatir],
          hareketler: [tekAyak({ ...g, aciklama: cariAciklama }, cariTur, g.tutar, islemId)],
        });
      },

      /** Kasadan bankaya yatırma / bankadan çekme: banka hesabına da aynı kayıt yazılır. */
      kasaBankaIslemKaydet(g: KasaBankaIslemGirisi) {
        kasaBankaTransfer(g, g.tur === 'bankaya-yatirilan');
      },

      /* ---------------------------- Banka ---------------------------- */
      bankaById,
      bankaBakiyesi,
      varsayilanBanka: state.bankaHesaplari.find((b) => b.varsayilan && b.aktif) ?? state.bankaHesaplari.find((b) => b.aktif),
      bankaHareketleriOf: (id: string) => state.bankaHareketleri.filter((h) => h.bankaHesapId === id),

      sonrakiBankaBelgeNo(tur: BankaBelgeTuru, tarih = islemTarihi()) {
        const yil = tarih.slice(0, 4);
        if (tur === 'gelen-havale') return sonrakiBelgeNo('tahsilat', tarih);
        if (tur === 'giden-havale') return sonrakiBelgeNo('odeme', tarih);
        if (tur === 'para-yatirma' || tur === 'para-cekme') return sonrakiSeri(`${tur === 'para-yatirma' ? 'BY' : 'BC'}-${yil}-`, state.kasaHareketleri, state.bankaHareketleri);
        return sonrakiSeri(`${BANKA_BELGE_ONEK[tur]}-${yil}-`, state.bankaHareketleri);
      },

      sonrakiBankaKod() {
        let max = 0;
        for (const b of state.bankaHesaplari) if (b.kod.startsWith('BNK-')) max = Math.max(max, Number(b.kod.slice(4)) || 0);
        return `BNK-${String(max + 1).padStart(2, '0')}`;
      },

      bankaHesabiKaydet(g: BankaHesabiGirisi) {
        if (g.acilisBakiyesi && g.acilisBakiyesi > 0) yilKontrol(g.acilisTarihi);
        if (!g.banka.trim()) throw new Error('Banka adı zorunlu.');
        if (state.bankaHesaplari.some((b) => b.kod === g.kod)) throw new Error('Bu hesap kodu zaten kullanılıyor.');
        const iban = ibanKontrol(g.iban);
        const hesap: BankaHesabi = {
          id: yeniId('banka'),
          kod: g.kod,
          banka: g.banka.trim(),
          sube: g.sube?.trim() || undefined,
          hesapNo: g.hesapNo?.trim() || undefined,
          iban,
          ad: g.sube?.trim() ? `${g.banka.trim()} · ${g.sube.trim()}` : g.banka.trim(),
          aciklama: g.aciklama,
          paraBirimi: 'TRY',
          varsayilan: !!g.varsayilan || !state.bankaHesaplari.some((b) => b.aktif),
          aktif: true,
          olusturma: g.acilisTarihi ?? islemTarihi(),
        };
        dispatch({ type: 'banka-kaydet', hesap });
        if (g.acilisBakiyesi && g.acilisBakiyesi > 0) {
          const tarih = g.acilisTarihi ?? hesap.olusturma;
          dispatch({
            type: 'toplu',
            bankaHareketleri: [
              { id: yeniId('bh'), islemId: yeniId('i'), islemTuru: 'devir', bankaHesapId: hesap.id, tarih, belgeNo: sonrakiSeri(`DVR-${tarih.slice(0, 4)}-`, state.bankaHareketleri), aciklama: 'Açılış bakiyesi', giris: g.acilisBakiyesi, cikis: 0 },
            ],
          });
        }
        return hesap;
      },

      /** Banka hesap kartını günceller. Hareketler değişmez. */
      bankaHesabiGuncelle(id: string, g: Omit<BankaHesabiGirisi, 'acilisBakiyesi' | 'acilisTarihi'>) {
        const eski = bankaById(id);
        if (!eski) throw new Error('Banka hesabı bulunamadı.');
        if (!g.banka.trim()) throw new Error('Banka adı zorunlu.');
        if (state.bankaHesaplari.some((b) => b.kod === g.kod && b.id !== id)) throw new Error('Bu hesap kodu zaten kullanılıyor.');
        const iban = ibanKontrol(g.iban, id);
        const hesap: BankaHesabi = {
          ...eski,
          kod: g.kod,
          banka: g.banka.trim(),
          sube: g.sube?.trim() || undefined,
          hesapNo: g.hesapNo?.trim() || undefined,
          iban,
          ad: g.sube?.trim() ? `${g.banka.trim()} · ${g.sube.trim()}` : g.banka.trim(),
          aciklama: g.aciklama,
          varsayilan: !!g.varsayilan || (eski.varsayilan && !state.bankaHesaplari.some((b) => b.id !== id && b.varsayilan)),
        };
        dispatch({ type: 'banka-kaydet', hesap });
        return hesap;
      },

      /**
       * Banka hesabı açılış fişi: yalnızca bu hesaba "devir" girişi yazar. Kasaya, cariye veya başka hesaba
       * yansımaz; hesap hareketlerinde ve raporlarda açılış/devir olarak görünür.
       */
      bankaAcilisFisiKaydet(g: BankaAcilisFisiGirisi) {
        acilisKontrol(g);
        dispatch({ type: 'toplu', bankaHareketleri: [bankaSatiri({ ...g, aciklama: g.aciklama || 'Açılış fişi' }, 'devir', g.tutar, yeniId('i'))] });
      },

      /** Banka modülündeki tüm işlemler tek giriş noktasından. */
      bankaIslemKaydet(g: BankaIslemGirisi) {
        const banka = bankaById(g.bankaHesapId);
        if (!banka) throw new Error('Banka hesabı seçilmelidir.');
        const ortak = { bankaHesapId: banka.id, tarih: g.tarih, belgeNo: g.belgeNo };
        const islemId = yeniId('i');
        switch (g.tur) {
          case 'para-yatirma':
          case 'para-cekme':
            kasaBankaTransfer(g, g.tur === 'para-yatirma');
            return;
          case 'virman': {
            const hedef = bankaById(g.hedefBankaHesapId);
            if (!hedef || hedef.id === banka.id) throw new Error('Farklı bir hedef hesap seçilmelidir.');
            const satirlar = [
              bankaSatiri({ ...ortak, aciklama: g.aciklama || `${hedef.ad} hesabına virman`, karsiBankaHesapId: hedef.id }, 'virman-giden', g.tutar, islemId),
              bankaSatiri({ ...ortak, bankaHesapId: hedef.id, aciklama: g.aciklama || `${banka.ad} hesabından virman`, karsiBankaHesapId: banka.id }, 'virman-gelen', g.tutar, islemId),
              ...(g.masraf ? masrafSatirlari(ortak, 'havale-eft', g.masraf, g.bsmv, islemId, 'Virman ücreti') : []),
            ];
            bankaBakiyeKontrol(satirlar);
            dispatch({ type: 'toplu', bankaHareketleri: satirlar });
            return;
          }
          case 'gelen-havale':
          case 'giden-havale': {
            const cari = cariById(g.cariId);
            if (!cari) throw new Error('Cari kart seçilmelidir.');
            const gelen = g.tur === 'gelen-havale';
            const aciklama = g.aciklama || `${gelen ? 'Gelen havale/EFT' : 'Giden havale/EFT'} · ${banka.banka}`;
            const satirlar = [
              bankaSatiri({ ...ortak, aciklama, cariId: cari.id }, g.tur, g.tutar, islemId),
              ...(g.masraf ? masrafSatirlari(ortak, 'havale-eft', g.masraf, g.bsmv, islemId) : []),
            ];
            bankaBakiyeKontrol(satirlar);
            dispatch({
              type: 'toplu',
              bankaHareketleri: satirlar,
              hareketler: [tekAyak({ cariId: cari.id, tarih: g.tarih, belgeNo: g.belgeNo, aciklama }, gelen ? 'tahsilat' : 'odeme', g.tutar, islemId)],
            });
            return;
          }
          case 'masraf': {
            const satirlar = masrafSatirlari(ortak, g.masrafTuru, g.tutar, g.bsmv && g.masrafTuru !== 'bsmv' && g.masrafTuru !== 'faiz', islemId, g.aciklama || undefined);
            bankaBakiyeKontrol(satirlar);
            dispatch({ type: 'toplu', bankaHareketleri: satirlar });
            return;
          }
        }
      },

      /** Çek tahsilatı: portföydeki alınan çek nakit tahsil edilir. Çek ödemesi: verdiğimiz kendi çekimiz kasadan ödenir. */
      kasaCekIslemKaydet(g: KasaCekIslemGirisi) {
        const cek = state.cekler.find((c) => c.id === g.cekId);
        if (!cek) throw new Error('Çek seçilmelidir.');
        if (g.tur === 'cek-tahsilat' && (cek.durum !== 'portfoy' || cek.kendiCekimiz)) throw new Error('Yalnızca portföydeki alınan çekler tahsil edilebilir.');
        if (g.tur === 'cek-odeme' && (cek.durum !== 'verildi' || !cek.kendiCekimiz)) throw new Error('Yalnızca verilmiş ve ödenmemiş kendi çeklerimiz ödenebilir.');
        const aciklama = g.aciklama || `${KASA_ISLEM_ETIKET[g.tur]} · ${cek.banka} · No ${cek.cekNo}`;
        dispatch({
          type: 'toplu',
          kasaHareketleri: [kasaSatiri({ ...g, aciklama }, g.tur, cek.tutar, yeniId('i'))],
          cek: { ...cek, durum: g.tur === 'cek-tahsilat' ? 'tahsil' : 'odendi' },
          cekOnceki: cek.durum,
        });
      },

      cariById,
      sonrakiBelgeNo,
      sonrakiCariKod,
      hareketlerOf: (cariId: string) => state.hareketler.filter((h) => h.cariId === cariId),

      cariKaydet(cari: Omit<CariKart, 'id'> & { id?: string }) {
        const kayit: CariKart = { ...cari, id: cari.id ?? yeniId('c') };
        dispatch({ type: 'cari-kaydet', cari: kayit });
        return kayit;
      },

      /** Toplu işlem: seçilen carilerin türünü değiştirir; yalnızca kaldırılmamış türler seçilebilir. Değişen kart sayısını döner. */
      cariTurDegistir(cariIds: string[], tur: CariTur) {
        const tanim = state.cariTurleri.find((t) => t.kod === tur);
        if (!tanim || tanim.pasif) throw new Error('Geçerli bir cari türü seçin.');
        const ids = new Set(cariIds);
        const degisen = state.cariler.filter((c) => ids.has(c.id) && c.tur !== tur).map((c) => c.id);
        if (!degisen.length) return 0;
        dispatch({ type: 'cari-tur-degistir', cariIds: degisen, tur });
        return degisen.length;
      },

      /** Nakit seçilirse aynı işlem seçilen kasaya da (aynı islemId ile) yazılır. */
      tahsilatOdemeKaydet(g: TahsilatOdemeGirisi) {
        if (!(g.tutar > 0)) throw new Error('Tutar sıfırdan büyük olmalı.');
        const islemId = yeniId('i');
        if (g.odemeSekli === 'nakit') {
          const kasa = kasaById(g.hesapId);
          const aciklama = g.aciklama || `${g.tur === 'tahsilat' ? 'Nakit tahsilat' : 'Nakit ödeme'} · ${kasa?.ad ?? ''}`;
          const kasaTur = g.tur === 'tahsilat' ? 'cari-tahsilat' : 'cari-odeme';
          dispatch({
            type: 'toplu',
            kasaHareketleri: [kasaSatiri({ ...g, kasaId: g.hesapId, cariId: g.cariId, aciklama }, kasaTur, g.tutar, islemId)],
            hareketler: [tekAyak({ ...g, aciklama }, g.tur, g.tutar, islemId)],
          });
          return;
        }
        if (g.odemeSekli === 'banka') {
          // Banka hesabına da gelen/giden havale olarak yazılır.
          const banka = bankaById(g.hesapId);
          if (!banka) throw new Error('Banka hesabı seçilmelidir.');
          const aciklama = g.aciklama || `${g.tur === 'tahsilat' ? 'Gelen havale/EFT' : 'Giden havale/EFT'} · ${banka.banka}`;
          const satir = bankaSatiri({ bankaHesapId: banka.id, tarih: g.tarih, belgeNo: g.belgeNo, aciklama, cariId: g.cariId }, g.tur === 'tahsilat' ? 'gelen-havale' : 'giden-havale', g.tutar, islemId);
          bankaBakiyeKontrol([satir]);
          dispatch({ type: 'toplu', bankaHareketleri: [satir], hareketler: [tekAyak({ ...g, aciklama }, g.tur, g.tutar, islemId)] });
          return;
        }
        const hesap = POS_HESAPLARI.find((x) => x.id === g.hesapId);
        if (!hesap) throw new Error('POS hesabı seçilmelidir.');
        if (!(g.tutar > 0)) throw new Error('Tutar sıfırdan büyük olmalı.');
        const aciklama = g.aciklama || `${g.tur === 'tahsilat' ? 'Tahsilat' : 'Ödeme'} · ${hesap.ad}`;
        dispatch({ type: 'hareket-ekle', hareketler: [{ ...tekAyak({ ...g, aciklama }, g.tur, g.tutar, islemId), posHesapId: hesap.id }] });
      },

      /**
       * Cari açılış fişi: yalnızca bu cari kartına seçilen yönde (borç/alacak) "devir" satırı yazar.
       * Karşı kart, kasa veya banka satırı oluşmaz.
       */
      cariAcilisFisiKaydet(g: CariAcilisFisiGirisi) {
        if (!cariById(g.cariId)) throw new Error('Cari kart seçilmelidir.');
        acilisKontrol(g);
        dispatch({ type: 'hareket-ekle', hareketler: [tekAyak({ ...g, aciklama: g.aciklama || 'Açılış fişi' }, 'devir', g.tutar, yeniId('i'), g.yon)] });
      },

      /** Dekontun iki ayağı aynı anda yazılır: Σborç = Σalacak. */
      dekontKaydet(g: DekontGirisi) {
        if (!g.karsiCariId || g.karsiCariId === g.cariId) throw new Error('Karşı cari kart seçilmelidir.');
        if (!(g.tutar > 0)) throw new Error('Tutar sıfırdan büyük olmalı.');
        const islemId = yeniId('i');
        const yon = CARI_ISLEM_YON[g.tur];
        const ters = yon === 'borc' ? 'alacak' : 'borc';
        dispatch({
          type: 'hareket-ekle',
          hareketler: [
            tekAyak({ ...g, karsiCariId: g.karsiCariId }, g.tur, g.tutar, islemId, yon),
            tekAyak({ ...g, aciklama: g.karsiAciklama?.trim() || g.aciklama, cariId: g.karsiCariId, karsiCariId: g.cariId }, g.tur, g.tutar, islemId, ters),
          ],
        });
      },

      /**
       * Fatura belgesi + cari hareketi + stok seçili satırların stok hareketleri aynı islemId ile yazılır.
       * Perakende faturada:
       * - Peşin (kasaId dolu): tutar kasaya giriş (iadede çıkış) olarak yazılır. Cari seçildiyse
       *   ekstrede fatura ve aynı belge no'lu tahsilat/ödeme satırı birlikte görünür (bakiye değişmez).
       * - Açık hesap (kasaId boş): cari zorunludur; tutar yalnızca cari karta yazılır.
       */
      faturaKaydet(giris: FaturaGirisi): Fatura {
        // Ödeme şekli: iadede yok; perakendede kasa doluysa peşin. Vade tarihi yalnızca vadeli faturada tutulur.
        let odemeTipi: FaturaOdemeTipi | undefined;
        if (!faturaIadeMi(giris.tur)) {
          if (faturaPerakendeMi(giris.tur)) odemeTipi = giris.kasaId ? 'pesin' : giris.odemeTipi === 'vadeli' ? 'vadeli' : 'acik-hesap';
          else odemeTipi = giris.odemeTipi ?? 'acik-hesap';
        }
        if (odemeTipi === 'vadeli' && !giris.vadeTarihi) throw new Error('Vadeli faturada vade tarihi zorunludur.');
        const g: FaturaGirisi = { ...giris, odemeTipi, vadeTarihi: odemeTipi === 'vadeli' ? giris.vadeTarihi : undefined };
        const t = faturaHesapla(g);
        const aciklama = g.aciklama || (g.iadeFaturaNo ? `${CARI_ISLEM_ETIKET[g.tur]} (${g.iadeFaturaNo})` : CARI_ISLEM_ETIKET[g.tur]);
        const perakende = faturaPerakendeMi(g.tur);
        const kasaId = perakende ? g.kasaId || undefined : undefined;
        const cari = cariById(g.cariId);
        if (g.cariId && !cari) throw new Error('Cari kart bulunamadı.');
        if (!cari && !kasaId) throw new Error(perakende ? 'Açık hesap (veresiye) perakende faturada cari kart seçilmelidir.' : 'Cari kart seçilmelidir.');
        if (state.faturalar.some((f) => f.belgeNo === g.belgeNo)) throw new Error(`${g.belgeNo} numaralı fatura zaten var.`);
        const islemId = yeniId('i');
        const fatura: Fatura = { ...g, cariId: cari?.id, kasaId, aciklama, id: yeniId('f'), islemId, toplam: t };
        const hareketler: CariHareket[] = [];
        const kasaHareketleri: KasaHareket[] = [];
        if (cari) {
          const base = { ...g, cariId: cari.id, aciklama };
          hareketler.push(tekAyak(base, g.tur, t.cariTutar, islemId));
          // Peşin perakende: tahsilat (iadede ödeme) satırı faturayı kapatır.
          if (kasaId) hareketler.push(tekAyak({ ...base, vadeTarihi: undefined, aciklama: `${aciklama} · peşin` }, g.tur === 'perakende-satis-iade-faturasi' ? 'odeme' : 'tahsilat', t.cariTutar, islemId));
        }
        if (kasaId) {
          const kasaAciklama = `${aciklama} · ${cari ? cariAdiKisa(cari) : g.musteriAdi || 'Perakende müşteri'}`;
          kasaHareketleri.push(
            kasaSatiri({ kasaId, tarih: g.tarih, belgeNo: g.belgeNo, aciklama: kasaAciklama, cariId: cari?.id }, g.tur === 'perakende-satis-iade-faturasi' ? 'perakende-iade' : 'perakende-satis', t.cariTutar, islemId),
          );
        }
        dispatch({
          type: 'toplu',
          hareketler,
          kasaHareketleri,
          stokHareketleri: faturaStokSatirlari({ ...g, cariId: cari?.id, aciklama }, islemId),
          fatura,
        });
        return fatura;
      },
      /** Fatura (bu yılın faturası ya da önceki yıldan devreden vade takibi kopyası — `devirYili` dolu). */
      faturaById: (id: string | undefined) => state.faturalar.find((f) => f.id === id) ?? state.devredenFaturalar.find((f) => f.id === id),

      /* ------------------------- Vade takibi -------------------------- */
      faturaOdemeleri: state.faturaOdemeleri,
      /** Takipteki (vadeli / açık hesap, kalanı olan) faturalar; `hepsi` ödenmişleri de getirir. */
      faturaTakip: (bugun: string, hepsi = false) => faturaTakipListesi([...state.faturalar, ...state.devredenFaturalar], state.faturaOdemeleri, bugun, hepsi, kapaliCariler()),
      /** Tek faturanın takip bilgisi (peşin / iade faturada undefined). */
      faturaTakibi(faturaId: string, bugun: string) {
        const f = state.faturalar.find((x) => x.id === faturaId) ?? state.devredenFaturalar.find((x) => x.id === faturaId);
        return f ? faturaTakipListesi([f, ...state.faturalar.filter((x) => faturaIadeMi(x.tur))], state.faturaOdemeleri, bugun, true, kapaliCariler()).find((x) => x.fatura.id === f.id) : undefined;
      },
      /**
       * "Ödendi işaretle": YALNIZCA takip işaretidir; kasa, banka ya da cari hareketi oluşturmaz.
       * Tutar kalan tutarı aşamaz; kalan sıfırlanınca fatura listelerden düşer.
       */
      /** Genel Durum raporunda stoğa elle birim fiyat girer; null kaldırır (rapor hesaplanan ortalamaya döner). */
      stokRaporFiyatiKaydet(stokId: string, birimFiyat: number | null, kullanici?: string) {
        if (!stokById(stokId)) throw new Error('Stok kartı bulunamadı.');
        if (birimFiyat != null && (!Number.isInteger(birimFiyat) || birimFiyat < 0)) throw new Error('Birim fiyat sıfır ya da daha büyük olmalı.');
        const mevcut = state.stokRaporFiyatlari?.find((x) => x.id === stokId);
        if ((mevcut?.birimFiyat ?? null) === birimFiyat) return;
        dispatch({
          type: 'stok-rapor-fiyati',
          stokId,
          fiyat: birimFiyat == null ? null : { id: stokId, birimFiyat, kullanici, zaman: new Date().toISOString() },
        });
      },
      faturaOdemeIsaretle(g: { faturaId: string; tarih: string; tutar: number; aciklama?: string; kullanici: string }) {
        const f = state.faturalar.find((x) => x.id === g.faturaId) ?? state.devredenFaturalar.find((x) => x.id === g.faturaId);
        if (!f) throw new Error('Fatura bulunamadı.');
        const tip = faturaOdemeTipi(f);
        if (!tip || tip === 'pesin') throw new Error('Bu fatura vade takibinde değil (peşin ya da iade).');
        if (!Number.isInteger(g.tutar) || g.tutar <= 0) throw new Error('Ödenen tutar sıfırdan büyük olmalı.');
        const takip = faturaTakipListesi([f, ...state.faturalar.filter((x) => faturaIadeMi(x.tur))], state.faturaOdemeleri, g.tarih, true, kapaliCariler())[0];
        if (!takip || g.tutar > takip.kalan) throw new Error(`Ödenen tutar kalan tutarı (${formatMoney(takip?.kalan ?? 0)}) aşamaz.`);
        const isaret: FaturaOdemeIsareti = {
          id: yeniId('fo'),
          faturaId: f.id,
          tarih: g.tarih,
          tutar: g.tutar,
          aciklama: g.aciklama?.trim() || undefined,
          kullanici: g.kullanici,
          zaman: new Date().toISOString(),
        };
        dispatch({ type: 'odeme-isaretle', isaret });
        return { isaret, kalan: takip.kalan - g.tutar };
      },
      /** Ödeme işaretini geri alır; fatura (kalanı varsa) listeye döner. */
      odemeIsaretiGeriAl(id: string) {
        dispatch({ type: 'odeme-isareti-geri-al', id });
      },
      /** Bir cari/kasa/stok hareketinin bağlı olduğu fatura. */
      faturaOfIslem: (islemId: string) => state.faturalar.find((f) => f.islemId === islemId) ?? state.devredenFaturalar.find((f) => f.islemId === islemId),
      faturaByBelgeNo: (belgeNo: string | undefined) => (belgeNo ? state.faturalar.find((f) => f.belgeNo === belgeNo) : undefined),

      /* ---------------------------- Stok ----------------------------- */
      stokById,
      stokHesabi,
      /** Kalan miktar kritik seviyenin altında mı (hizmetler hariç). */
      stokKritik(id: string) {
        const st = stokById(id);
        return !!st && st.tur !== 'hizmet' && st.kritikSeviye != null && stokHesabi(id).ozet.kalan < st.kritikSeviye;
      },
      /** Bir faturaya (islemId) bağlı stok hareketleri. */
      stokHareketleriOfIslem: (islemId: string) => state.stokHareketleri.filter((h) => h.islemId === islemId),

      sonrakiStokKod(tur: StokTur) {
        const onek = `${STOK_KOD_ONEK[tur]}-`;
        let max = 0;
        for (const x of state.stoklar) if (x.kod.startsWith(onek)) max = Math.max(max, Number(x.kod.slice(onek.length)) || 0);
        return `${onek}${String(max + 1).padStart(4, '0')}`;
      },

      sonrakiStokBelgeNo(tarih = islemTarihi()) {
        return sonrakiSeri(`SYM-${tarih.slice(0, 4)}-`, state.stokHareketleri);
      },

      /** Yeni kart veya düzenleme (id verilirse). Kod benzersizdir. */
      stokKaydet(g: StokKartGirisi, id?: string) {
        const kod = g.kod.trim().toLocaleUpperCase('tr-TR');
        if (!kod) throw new Error('Stok kodu zorunlu.');
        if (!g.ad.trim()) throw new Error('Stok adı zorunlu.');
        if (!id && g.acilisMiktari && g.acilisMiktari > 0) yilKontrol(g.acilisTarihi);
        if (state.stoklar.some((x) => x.kod.toLocaleUpperCase('tr-TR') === kod && x.id !== id)) throw new Error('Bu stok kodu zaten kullanılıyor.');
        if (g.barkod && state.stoklar.some((x) => x.barkod === g.barkod && x.id !== id)) throw new Error('Bu barkod başka bir stok kartında kayıtlı.');
        const eski = stokById(id);
        if (eski && eski.tur !== g.tur && (eski.tur === 'hizmet' || g.tur === 'hizmet') && state.stokHareketleri.some((h) => h.stokId === eski.id)) {
          throw new Error('Hareket görmüş kartın hizmet / stoklu türü değiştirilemez.');
        }
        const stok: StokKart = {
          id: eski?.id ?? yeniId('s'),
          kod,
          ad: g.ad.trim(),
          tur: g.tur,
          birim: g.birim,
          kdvOrani: g.kdvOrani,
          alisFiyati: g.alisFiyati,
          satisFiyati: g.satisFiyati,
          barkod: g.barkod?.trim() || undefined,
          grup: g.grup?.trim() || undefined,
          kritikSeviye: g.tur === 'hizmet' ? undefined : g.kritikSeviye,
          aciklama: g.aciklama?.trim() || undefined,
          aktif: eski?.aktif ?? true,
          olusturma: eski?.olusturma ?? g.acilisTarihi ?? islemTarihi(),
        };
        dispatch({ type: 'stok-kaydet', stok });
        if (!eski && g.tur !== 'hizmet' && g.acilisMiktari && g.acilisMiktari > 0) {
          const tarih = g.acilisTarihi ?? stok.olusturma;
          const maliyet = g.acilisMaliyeti ?? g.alisFiyati;
          dispatch({
            type: 'toplu',
            stokHareketleri: [
              { id: yeniId('sh'), stokId: stok.id, tarih, belgeNo: `DVR-${tarih.slice(0, 4)}`, hareketTuru: 'devir', miktar: miktarYuvarla(g.acilisMiktari), birimFiyat: maliyet, tutar: Math.round(g.acilisMiktari * maliyet), islemId: yeniId('i'), aciklama: 'Açılış stoku' },
            ],
          });
        }
        return stok;
      },

      /** Sayım fazlası / fire (sayım eksiği) / açılış. Fire kalan miktarı aşamaz. */
      stokDuzeltmeKaydet(g: StokDuzeltmeGirisi) {
        const stok = stokById(g.stokId);
        if (!stok) throw new Error('Stok kartı seçilmelidir.');
        if (stok.tur === 'hizmet') throw new Error('Hizmet kartlarında miktar takibi yapılmaz.');
        if (!(g.miktar > 0)) throw new Error('Miktar sıfırdan büyük olmalı.');
        const kalan = stokHesabi(stok.id).ozet.kalan;
        if (g.tur === 'fire' && g.miktar > kalan) throw new Error(`Kalan miktar yetersiz (mevcut ${formatMiktar(kalan)} ${stok.birim}).`);
        const birimFiyat = g.tur === 'devir' ? (g.birimMaliyet ?? stok.alisFiyati) : 0;
        dispatch({
          type: 'toplu',
          stokHareketleri: [
            { id: yeniId('sh'), stokId: stok.id, tarih: g.tarih, belgeNo: g.belgeNo, hareketTuru: g.tur, miktar: miktarYuvarla(g.miktar), birimFiyat, tutar: Math.round(g.miktar * birimFiyat), islemId: yeniId('i'), aciklama: g.aciklama },
          ],
        });
      },

      /* --------------------- Silme / Son Silinenler --------------------- */
      /** Silinecek kayıtların önizlemesi; `engel` doluysa silinemez. */
      silmePlani: (hedef: SilmeHedefi) => silmePlaniOlustur(state, hedef),

      /** Açıklama zorunlu. Bağlı tüm satırlar birlikte silinir ve Son Silinenler'e yazılır. */
      sil(hedef: SilmeHedefi, aciklama: string, kullanici: string): SilinenKayit {
        if (aciklama.trim().length < 3) throw new Error('Silme açıklaması zorunlu (en az 3 karakter).');
        const p = silmePlaniOlustur(state, hedef);
        if (p.engel) throw new Error(p.engel);
        const kayit: SilinenKayit = {
          id: yeniId('sil'),
          tur: p.tur,
          modul: p.modul,
          baslik: p.baslik,
          ozet: p.ozet,
          tutar: p.tutar,
          etkiler: p.etkiler,
          aciklama: aciklama.trim(),
          silen: kullanici,
          silmeZamani: new Date().toISOString(),
          veri: p.veri,
        };
        dispatch({ type: 'sil', kayit });
        return kayit;
      },

      /* ---------------------------- Belgeler ----------------------------- */
      /** Bir işleme eklenmiş belgeler (eklenme sırasıyla). */
      belgelerOf: (islemId: string) => state.belgeler.filter((b) => b.islemId === islemId),
      /** Sağ tık hedefinin işlemi (belge eklenebilir mi?). */
      hedefIslemId: (hedef: SilmeHedefi) => hedefIslemId(state, hedef),
      /** Tek belgeyi siler; Son Silinenler'e yazılır ve oradan geri yüklenebilir (dosya depoda kalır). */
      belgeSil(belgeId: string, aciklama: string, kullanici: string): SilinenKayit {
        const p = belgeSilmePlani(state, belgeId);
        if (p.engel) throw new Error(p.engel);
        const kayit: SilinenKayit = {
          id: yeniId('sil'),
          tur: 'belge',
          modul: p.modul,
          baslik: p.baslik,
          ozet: p.ozet,
          etkiler: [],
          aciklama: aciklama.trim() || 'Belge silindi',
          silen: kullanici,
          silmeZamani: new Date().toISOString(),
          veri: p.veri,
        };
        dispatch({ type: 'sil', kayit });
        return kayit;
      },

      geriYuklemeEngeli: (id: string) => {
        const k = state.silinenler.find((x) => x.id === id);
        return k ? geriYuklemeEngeli(state, k) : 'Kayıt bulunamadı.';
      },

      /** Silinen kaydı bağlı satırlarıyla birlikte aynen geri yazar. */
      geriYukle(id: string, kullanici: string) {
        const k = state.silinenler.find((x) => x.id === id);
        if (!k) throw new Error('Kayıt bulunamadı.');
        const engel = geriYuklemeEngeli(state, k);
        if (engel) throw new Error(engel);
        dispatch({ type: 'geri-yukle', id, kullanici, zaman: new Date().toISOString() });
      },

      cekGirisKaydet(g: CekGirisi) {
        if (!(g.tutar > 0)) throw new Error('Tutar sıfırdan büyük olmalı.');
        const islemId = yeniId('i');
        const aciklama = g.aciklama || `Çek girişi · ${g.banka} · No ${g.cekNo}`;
        // Çek ve cari hareketi tek aksiyonla yazılır: biri hata verirse hiçbiri yazılmaz (yarım kalmış çek olmaz).
        dispatch({
          type: 'toplu',
          hareketler: [tekAyak({ ...g, aciklama }, 'cek-giris', g.tutar, islemId)],
          cek: {
            id: yeniId('k'),
            cekNo: g.cekNo,
            banka: g.banka,
            sube: g.sube,
            hesapNo: g.hesapNo,
            kesideci: g.kesideci,
            vadeTarihi: g.vadeTarihi,
            tutar: g.tutar,
            durum: 'portfoy',
            alinanCariId: g.cariId,
            kendiCekimiz: false,
            girisIslemId: islemId,
          },
          cekOnceki: null,
        });
      },

      cekCikisKaydet(g: CekCikisGirisi) {
        const islemId = yeniId('i');
        if (g.sekil === 'ciro') {
          const cek = state.cekler.find((c) => c.id === g.cekId);
          if (!cek || cek.durum !== 'portfoy') throw new Error('Portföyde olmayan çek ciro edilemez.');
          const aciklama = g.aciklama || `Çek çıkışı (ciro) · ${cek.banka} · No ${cek.cekNo}`;
          dispatch({
            type: 'toplu',
            hareketler: [tekAyak({ ...g, aciklama, vadeTarihi: cek.vadeTarihi }, 'cek-cikis', cek.tutar, islemId)],
            cek: { ...cek, durum: 'ciro', verilenCariId: g.cariId, cikisIslemId: islemId },
            cekOnceki: cek.durum,
          });
          return;
        }
        if (!(g.tutar > 0)) throw new Error('Tutar sıfırdan büyük olmalı.');
        const aciklama = g.aciklama || `Çek çıkışı (kendi çekimiz) · ${g.banka} · No ${g.cekNo}`;
        dispatch({
          type: 'toplu',
          hareketler: [tekAyak({ ...g, aciklama, vadeTarihi: g.vadeTarihi }, 'cek-cikis', g.tutar, islemId)],
          cek: {
            id: yeniId('k'),
            cekNo: g.cekNo,
            banka: g.banka,
            kesideci: firmaBul(aktifFirma() ?? 'merkez')?.ad ?? 'Firmamız',
            vadeTarihi: g.vadeTarihi,
            tutar: g.tutar,
            durum: 'verildi',
            verilenCariId: g.cariId,
            kendiCekimiz: true,
            cikisIslemId: islemId,
          },
          cekOnceki: null,
        });
      },
    };
  }
}

export type CariStore = ReturnType<typeof apiOlustur>;

const Ctx = createContext<CariStore | null>(null);
interface HamDepo {
  state: State;
  dispatch: (a: Action) => void;
  /** Düzenleme kapsamından bağımsız, her zaman güncel depo. */
  store: CariStore;
  /** `fn` sırasında yazılan işlemin kimliğini yakalar (yeni kayda belge bağlamak için). */
  islemYakala(fn: () => void): string | undefined;
}
const HamCtx = createContext<HamDepo | null>(null);
/** Düzenleme kipinde düzenlenen işlemin kimliği (formdaki belge alanı mevcut belgeleri gösterir). */
const DuzenlenenIslemCtx = createContext<string | undefined>(undefined);

/** Bir aksiyonun yazdığı işlem kimlikleri. */
function aksiyonIslemleri(a: Action): string[] {
  const ids: string[] = [];
  const topla = (xs?: { islemId?: string }[]) => xs?.forEach((x) => x.islemId && ids.push(x.islemId));
  if (a.type === 'toplu') {
    topla(a.hareketler);
    topla(a.kasaHareketleri);
    topla(a.bankaHareketleri);
    topla(a.stokHareketleri);
    if (a.fatura) ids.push(a.fatura.islemId);
  } else if (a.type === 'hareket-ekle') topla(a.hareketler);
  return ids;
}

/** Çalışma yılı bağlamı: seçili yıl, mevcut yıllar, yıl seçimi ve devir. */
export interface CalismaYiliDurumu {
  /** Seçili çalışma yılı; null ise seçim ekranı gösterilir. */
  yil: number | null;
  /** Verisi olan yıllar (küçükten büyüğe). */
  yillar: number[];
  /**
   * Yılı seçer; yıl yoksa kartlar önceki yıldan kopyalanarak boş açılır. null: seçimi temizler.
   * Bulutta yalnızca seçilen yılın verisi yüklenir (yeni yıl için kartların kopyalanacağı yıl da); söz bunu bekler.
   */
  yilSec(yil: number | null): Promise<void>;
  /** Bir yılın deposu (devir önizlemesi için). Bulutta yüklenmemiş yıl için undefined (bkz. `yilYuklu`). */
  yilVerisi(yil: number): State | undefined;
  /** Yılın verisi bu cihazda hazır mı (bulutta yıllar ihtiyaç oldukça ayrı ayrı yüklenir; olmayan yıl hazır sayılır). */
  yilYuklu(yil: number): boolean;
  /** Seçili yılın yüklenmesi başarısız olduysa hata metni. */
  yilHatasi: string | null;
  /** Yılları yükler (devir, ayarlar); bitince yüklenen yılların depolarını döner. */
  yillariYukle(yillar: number[]): Promise<Record<string, State>>;
  /** Seçili yıldan sonraki yıla devir yapar (seçilenler açılış fişi olur). */
  devirYap(secim: DevirSecimi, kullanici: string): void;
  /**
   * Siteyi sıfırlar (Ayarlar, yalnızca yönetici): her çalışma yılının deposu boş hale getirilir.
   * Kullanıcılar/giriş etkilenmez. Bulutta normal (revizyonlu) yazışla yapılır; silinen kayıtların önceki hali `kayit_gecmisi`nde kalır.
   */
  siteyiSifirla(yillar: number[]): Promise<void>;
  /** Cari türü listesini tüm çalışma yıllarına yazar (Ayarlar). */
  cariTurleriKaydet(turler: CariTurTanim[]): void;
}
const YilCtx = createContext<CalismaYiliDurumu | null>(null);

function ilkDonemler(firma: FirmaKimlik | null): Donemler {
  const buYil = new Date().getFullYear();
  if (BULUT_MODU || !firma) return { yillar: {} };
  // Örnek veriler (geliştirme) yalnızca Merkez'de; diğer firmalar boş açılır.
  if (!BOS_VERI) return { yillar: firma === VARSAYILAN_FIRMA ? donemlereAyir(ORNEK_DURUM, buYil) : { [String(buYil)]: BOS_DURUM } };
  return yerelDonemler(firma) ?? { yillar: { [String(buYil)]: BOS_DURUM } };
}

/**
 * Bu tarayıcıda saklı (bulut öncesi) veriler; hiç yıl yoksa null. Saklı veriye dokunmaz.
 * Firmalardan önce girilmiş veri Merkez'indir; diğer firmaların kendi ayrı tarayıcı verisi vardır.
 */
export function yerelDonemler(firma: FirmaKimlik | null = aktifFirma()): Donemler | null {
  if (!firma) return null;
  const okunan = veriOku<Donemler>({ yillar: {} }, firma);
  const yillar: Record<string, State> = {};
  for (const [y, v] of Object.entries(okunan.yillar ?? {})) yillar[y] = durumTamamla(BOS_DURUM, v as unknown as Record<string, unknown>);
  return Object.keys(yillar).length ? { yillar } : null;
}

/** Bulut bağlamı: senkron durumu ve tarayıcıdaki verilerin aktarımı. */
export interface BulutBaglami {
  durum: SenkronDurumu;
  /** Bulutta hiç çalışma yılı yok (ilk kurulum). */
  bulutBos: boolean;
  /** Yılların verisini olduğu gibi buluta yazar (aktarma). */
  yilYaz(yil: string, veri: State): void;
  /** Bulut boşken boş bir çalışma yılıyla başlar. */
  bosBasla(): void;
  /** Elle eşitleme: diğer cihazların değişikliklerini hemen alır, bekleyenleri gönderir. */
  esitle(): Promise<void>;
}
const BulutCtx = createContext<BulutBaglami | null>(null);
export const useBulut = () => useContext(BulutCtx);

/**
 * Seçili firmanın deposu. Firma değişince depo baştan kurulur (`key`): bir firmanın verisi, senkronu ve
 * bekleyen değişiklikleri diğerine asla taşınmaz. Firma seçilmemişken depo boştur ve buluta bağlanmaz.
 */
export function CariStoreProvider({ children }: { children: ReactNode }) {
  const { firma, saltOkunur } = useFirma();
  return (
    <FirmaDeposu key={firma ?? '-'} firma={firma} saltOkunur={saltOkunur}>
      {children}
    </FirmaDeposu>
  );
}

function FirmaDeposu({ firma, saltOkunur, children }: { firma: FirmaKimlik | null; saltOkunur: boolean; children: ReactNode }) {
  // Bulut modunda veri Supabase'tedir (bkz. bulutSenkron.ts); her cihaz aynı veriyi görür.
  // Test/demo yayınında (VITE_BOS_VERI) veri tarayıcıda kalıcıdır: yenilemede ve yeni sürümde SIFIRLANMAZ (bkz. kalicilik.ts).
  // Her firmanın ve her çalışma yılının deposu ayrıdır; ekran seçili firmanın seçili yılının deposuyla çalışır.
  const [donemler, setDonemlerYerel] = useState<Donemler>(() => ilkDonemler(firma));
  const [yil, setYil] = useState<number | null>(() => {
    const y = aktifYil();
    // Firma yetkileri yüklenirken (firma henüz null) saklı yıl seçimine dokunma.
    if (BULUT_MODU || !firma) return firma ? y : null;
    if (y && donemler.yillar[String(y)]) return y;
    aktifYilAyarla(null);
    return null;
  });
  const { kullanici } = useAuth();
  const oturumId = BULUT_MODU && firma ? kullanici?.id : undefined;
  const [senkron, setSenkron] = useState<BulutSenkron | null>(null);
  const [senkronDurumu, setSenkronDurumu] = useState<SenkronDurumu | null>(null);
  useEffect(() => {
    if (!oturumId || !firma) return;
    const s = new BulutSenkron(
      firma,
      BOS_DURUM,
      (v) => durumTamamla(BOS_DURUM, v as Record<string, unknown>),
      (d, durum) => {
        setDonemlerYerel(d);
        setSenkronDurumu(durum);
      },
      (a) => (st) => reducer(st ?? BOS_DURUM, a as Action),
      oturumId,
      yenidenDogrula,
    );
    setSenkron(s);
    void s.baslat();
    return () => {
      s.durdur();
      setSenkron(null);
      setSenkronDurumu(null);
      setDonemlerYerel({ yillar: {} });
    };
  }, [oturumId, firma]);
  // Bulutta yalnızca seçili yılın verisi yüklenir (açılışta tüm yıllar indirilmez).
  const [yilHatasi, setYilHatasi] = useState<{ yil: number; hata: string } | null>(null);
  useEffect(() => {
    if (!senkron || !yil) return;
    let iptal = false;
    senkron.yilIste(yil).catch((e: unknown) => {
      if (!iptal) setYilHatasi({ yil, hata: e instanceof Error ? e.message : String(e) });
    });
    return () => {
      iptal = true;
    };
  }, [senkron, yil]);
  // Bulutta seçili yıl yoksa (silinmiş/başka hesap) seçim ekranına dön.
  useEffect(() => {
    if (BULUT_MODU && senkronDurumu?.asama === 'hazir' && yil && !senkronDurumu.yillar.includes(yil) && !donemler.yillar[String(yil)]) {
      aktifYilAyarla(null);
      setYil(null);
    }
  }, [donemler, yil, senkronDurumu]);
  // Bir yıla değişiklik: bulutta senkron üzerinden (sunucuya yazılır), değilse yerel durum.
  const yilDegistir = useCallback(
    (hedefYil: number | string, islem: YilIslemi, aksiyon?: Action) => {
      // Salt okunur yetki: sunucu da reddeder, ama kullanıcı hatayı yazmaya çalışmadan görsün.
      if (saltOkunur) throw new Error('Bu firmada yalnızca görüntüleme yetkiniz var; değişiklik yapamazsınız.');
      if (BULUT_MODU) {
        if (!senkron) throw new Error('Bulut bağlantısı hazır değil.');
        senkron.uygula(hedefYil, islem, aksiyon);
        return;
      }
      if (!firma) throw new Error('Önce firma seçin.');
      const k = String(hedefYil);
      setDonemlerYerel((d) => ({ yillar: { ...d.yillar, [k]: islem(d.yillar[k], d) } }));
    },
    [senkron, firma, saltOkunur],
  );
  // Tarayıcıda kalıcılık: art arda değişikliklerde tüm yılları her seferinde JSON'a çevirmemek için kısa gecikmeyle
  // tek yazış; sayfa kapanırken ya da depo kapanırken (firma değişimi) son hal hemen yazılır.
  const yerelKalici = BOS_VERI && !BULUT_MODU && !!firma;
  const sonDonemler = useRef(donemler);
  sonDonemler.current = donemler;
  useEffect(() => {
    if (!yerelKalici || !firma) return;
    const t = setTimeout(() => veriYaz(donemler, firma), 300);
    return () => clearTimeout(t);
  }, [donemler, firma, yerelKalici]);
  useEffect(() => {
    if (!yerelKalici || !firma) return;
    const yaz = () => veriYaz(sonDonemler.current, firma);
    window.addEventListener('pagehide', yaz);
    return () => {
      window.removeEventListener('pagehide', yaz);
      yaz();
    };
  }, [firma, yerelKalici]);
  const yilListesi = useMemo(
    () => (BULUT_MODU ? (senkronDurumu?.yillar ?? []) : Object.keys(donemler.yillar).map(Number).sort((a, b) => a - b)),
    [donemler, senkronDurumu?.yillar],
  );
  const yuklenenYillar = senkronDurumu?.yuklenen;
  const yilYuklu = useCallback(
    (y: number) => !BULUT_MODU || (!!yuklenenYillar && (yuklenenYillar.includes(y) || !yilListesi.includes(y))),
    [yuklenenYillar, yilListesi],
  );
  const yillariYukle = useCallback(
    async (ys: number[]) => {
      if (senkron) for (const y of ys) await senkron.yilIste(y); // sırayla: küçük sunucu aynı anda birkaç büyük okumada zaman aşımına düşüyordu
      return senkron ? senkron.donemler.yillar : sonDonemler.current.yillar;
    },
    [senkron],
  );
  const gosterilenYil = yil ?? yilListesi[yilListesi.length - 1] ?? new Date().getFullYear();
  const state = donemler.yillar[String(gosterilenYil)] ?? BOS_DURUM;
  const hamDispatch = useCallback((a: Action) => yilDegistir(gosterilenYil, (s) => reducer(s ?? BOS_DURUM, a), a), [gosterilenYil, yilDegistir]);
  const yilDurumu = useMemo<CalismaYiliDurumu>(
    () => ({
      yil,
      yillar: yilListesi,
      async yilSec(y) {
        if (y != null && !yilListesi.includes(y) && !donemler.yillar[String(y)]) {
          // Yeni yıl: kartlar en yakın yıldan kopyalanır; o yılın verisi önce yüklenmeli.
          const onceki = yilListesi.filter((x) => x < y).sort((a, b) => b - a)[0];
          const sonraki = yilListesi.filter((x) => x > y).sort((a, b) => a - b)[0];
          const kaynak = onceki ?? sonraki;
          if (kaynak != null) await yillariYukle([kaynak]);
        }
        aktifYilAyarla(y);
        setYil(y);
        if (y == null || yilListesi.includes(y) || donemler.yillar[String(y)]) return;
        yilDegistir(y, (mevcut, d) => {
          if (mevcut) return mevcut;
          const onceki = Object.keys(d.yillar).map(Number).filter((x) => x < y).sort((a, b) => b - a)[0];
          const sonraki = Object.keys(d.yillar).map(Number).filter((x) => x > y).sort((a, b) => a - b)[0];
          const kaynak = d.yillar[String(onceki ?? sonraki)];
          return yeniYilDurumu(BOS_DURUM, kaynak);
        });
      },
      yilVerisi: (y) => donemler.yillar[String(y)],
      yilYuklu,
      yilHatasi: yilHatasi && yilHatasi.yil === yil ? yilHatasi.hata : null,
      yillariYukle,
      devirYap(secim, kullanici) {
        if (!yil) throw new Error('Önce çalışma yılını seçin.');
        // Tekrar devirde hedef yılın mevcut hali gerekir (eksi bakiye kontrolü, yeni yılın kayıtları korunur).
        if (!yilYuklu(yil) || !yilYuklu(yil + 1)) throw new Error(`${yil + 1} yılının verileri henüz yüklenmedi; biraz sonra tekrar deneyin.`);
        if (!donemler.yillar[String(yil)]) return;
        // Tekrar devir önceki açılış fişlerini yenisiyle değiştirir; yeni yılda o parayla yapılmış çıkışlar varsa
        // (ör. devredilen kasa harcandıysa) kasa/banka eksiye düşmemeli.
        const hedefOnce = donemler.yillar[String(yil + 1)];
        if (hedefOnce) {
          const sonra = devirUygula(donemler.yillar[String(yil)]!, yil, hedefOnce, secim, kullanici);
          const engel = eksiBakiyeEngeli(hedefOnce, sonra);
          if (engel) throw new Error(`Devir yapılamadı: ${yil + 1} yılında ${engel} Önce ${yil + 1} yılındaki ilgili çıkışları düzeltin ya da bu kalemi devretmeyin.`);
        }
        yilDegistir(yil + 1, (hedefMevcut, d) => {
          const kaynak = d.yillar[String(yil)];
          if (!kaynak) return hedefMevcut ?? BOS_DURUM;
          const hedef = hedefMevcut ?? yeniYilDurumu(BOS_DURUM, kaynak);
          return devirUygula(kaynak, yil, hedef, secim, kullanici);
        });
      },
      async siteyiSifirla(secilen) {
        // Yalnızca seçilen yıllar sıfırlanır; diğer yıllara dokunulmaz.
        const hedef = [...new Set(secilen)].filter((y) => yilListesi.includes(y));
        if (!hedef.length) throw new Error('Sıfırlanacak çalışma yılını seçin.');
        // Her yıl sıfırlanmadan önce yüklenir (cari türleri bir ayardır; sıfırlamada korunur).
        await yillariYukle(hedef);
        for (const y of hedef) yilDegistir(y, (m) => ({ ...BOS_DURUM, cariTurleri: m?.cariTurleri ?? BOS_DURUM.cariTurleri }));
      },
      cariTurleriKaydet(turler) {
        const hata = cariTurleriHatasi(turler);
        if (hata) throw new Error(hata);
        const a: Action = { type: 'cari-turleri', turler };
        for (const y of yilListesi.length ? yilListesi : [gosterilenYil]) yilDegistir(y, (s) => reducer(s ?? BOS_DURUM, a), a);
      },
    }),
    [yil, yilListesi, donemler, yilDegistir, gosterilenYil, yilYuklu, yillariYukle, yilHatasi],
  );
  const bulut = useMemo<BulutBaglami | null>(
    () =>
      senkron && senkronDurumu
        ? {
            durum: senkronDurumu,
            bulutBos: senkron.bulutBos && !Object.keys(donemler.yillar).length,
            yilYaz: (y, veri) => senkron.uygula(y, () => veri),
            bosBasla: () => senkron.bosYil(new Date().getFullYear()),
            esitle: () => senkron.simdiEsitle(),
          }
        : null,
    [senkron, senkronDurumu, donemler],
  );
  const dinleyici = useRef<((a: Action) => void) | null>(null);
  const dispatch = useCallback(
    (a: Action) => {
      // Çalışma yılı kuralı: işlem tarihleri seçili yılın içinde olmalı (çek / fatura vadeleri hariç).
      for (const t of aksiyonTarihleri(a)) yilKontrol(t);
      dinleyici.current?.(a);
      hamDispatch(a);
    },
    [hamDispatch],
  );
  const islemYakala = useCallback((fn: () => void) => {
    let bulunan: string | undefined;
    const onceki = dinleyici.current;
    dinleyici.current = (a) => {
      bulunan ??= aksiyonIslemleri(a)[0];
    };
    try {
      fn();
    } finally {
      dinleyici.current = onceki;
    }
    return bulunan;
  }, []);
  const value = useMemo(() => apiOlustur(state, dispatch), [state, dispatch]);
  const ham = useMemo(() => ({ state, dispatch, store: value, islemYakala }), [state, dispatch, value, islemYakala]);
  return (
    <BulutCtx.Provider value={bulut}>
      <YilCtx.Provider value={yilDurumu}>
        <HamCtx.Provider value={ham}>
          <Ctx.Provider value={value}>{children}</Ctx.Provider>
        </HamCtx.Provider>
      </YilCtx.Provider>
    </BulutCtx.Provider>
  );
}

/** Yeni oluşturulan kimlikleri eski işleminkilerle değiştirir (fatura/çek adresi ve bağlantılar korunur). */
function kimlikleriKoru(aksiyonlar: Action[], eski: SilinenVeri, islemId: string): Action[] {
  const yeniIslemler = new Set(aksiyonlar.flatMap(aksiyonIslemleri));
  if (yeniIslemler.size !== 1) return aksiyonlar;
  const yeni = [...yeniIslemler][0]!;
  const eskiFatura = eski.faturalar?.length === 1 ? eski.faturalar[0] : undefined;
  const eskiCek = eski.cekler?.length === 1 && eski.cekler[0]!.sonra === null ? eski.cekler[0]!.once : undefined;
  const isl = <T extends { islemId: string }>(x: T): T => (x.islemId === yeni ? { ...x, islemId } : x);
  const cek = (c: Cek): Cek => ({
    ...c,
    id: eskiCek && (c.girisIslemId === yeni || c.cikisIslemId === yeni) ? eskiCek.id : c.id,
    girisIslemId: c.girisIslemId === yeni ? islemId : c.girisIslemId,
    cikisIslemId: c.cikisIslemId === yeni ? islemId : c.cikisIslemId,
  });
  return aksiyonlar.map((a): Action => {
    switch (a.type) {
      case 'toplu':
        return {
          ...a,
          hareketler: a.hareketler?.map(isl),
          kasaHareketleri: a.kasaHareketleri?.map(isl),
          bankaHareketleri: a.bankaHareketleri?.map(isl),
          stokHareketleri: a.stokHareketleri?.map(isl),
          cek: a.cek && cek(a.cek),
          fatura: a.fatura && { ...isl(a.fatura), id: eskiFatura?.id ?? a.fatura.id },
        };
      case 'hareket-ekle':
        return { ...a, hareketler: a.hareketler.map(isl) };
      case 'cek-kaydet':
        return { ...a, cek: cek(a.cek) };
      default:
        return a;
    }
  });
}

/**
 * Düzenleme kipi: içindeki formlar `useCariStore()` ile eski işlem yokmuş gibi çalışan bir depo alır
 * (bakiye, belge no ve kontroller buna göre). Form kaydettiğinde eski işlemin tüm bağlı kayıtları
 * çıkarılır ve yenileri tek seferde yazılır; işlem/fatura/çek kimlikleri korunur. Sonuçta kasa/banka
 * eksiye ya da stok sıfırın altına düşüyorsa kayıt yapılmaz ve hata formda gösterilir.
 */
export function DuzenlemeKapsami({ islemId, children, engelde }: { islemId: string; children: ReactNode; engelde: (engel: string) => ReactNode }) {
  const ham = useContext(HamCtx);
  if (!ham) throw new Error('DuzenlemeKapsami, CariStoreProvider içinde kullanılmalı.');
  const { state, dispatch } = ham;
  // Kapsam açıldığı andaki durumla sabitlenir; kayıttan sonra yeniden hesaplanmaz.
  const [kapsam] = useState(() => {
    const plan = silmePlaniOlustur(state, { tur: 'islem', islemId });
    if (plan.durumEngeli || !plan.etkiler.length) return { engel: plan.durumEngeli ?? plan.engel ?? 'Kayıt bulunamadı.', plan: null, haric: null };
    return { engel: null, plan, haric: kayitlariCikar(state, plan.veri) };
  });
  const store = useMemo(() => {
    const { plan, haric } = kapsam;
    if (!plan || !haric) return null;
    let tamam = false;
    const tampon: Action[] = [];
    const api = apiOlustur(haric, (a) => (tamam ? dispatch(a) : tampon.push(a)));
    const kaydet = () => {
      const aksiyon: Action = { type: 'duzenle', veri: plan.veri, aksiyonlar: kimlikleriKoru(tampon.splice(0), plan.veri, islemId) };
      const son = reducer(state, aksiyon);
      const ids = { kasa: new Set<string>(), banka: new Set<string>(), stok: new Set<string>() };
      const eski = plan.veri;
      eski.kasaHareketleri?.forEach((h) => ids.kasa.add(h.kasaId));
      eski.bankaHareketleri?.forEach((h) => ids.banka.add(h.bankaHesapId));
      eski.stokHareketleri?.forEach((h) => ids.stok.add(h.stokId));
      son.kasaHareketleri.filter((h) => h.islemId === islemId).forEach((h) => ids.kasa.add(h.kasaId));
      son.bankaHareketleri.filter((h) => h.islemId === islemId).forEach((h) => ids.banka.add(h.bankaHesapId));
      son.stokHareketleri.filter((h) => h.islemId === islemId).forEach((h) => ids.stok.add(h.stokId));
      const engel = sonBakiyeEngeli(son, ids, state);
      if (engel) throw new Error(engel);
      tamam = true;
      dispatch(aksiyon);
    };
    const sarili: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(api)) {
      sarili[k] =
        typeof v === 'function'
          ? (...args: unknown[]) => {
              if (tamam) return (v as (...a: unknown[]) => unknown)(...args);
              const once = tampon.length;
              try {
                const r = (v as (...a: unknown[]) => unknown)(...args);
                if (tampon.length > once) kaydet();
                return r;
              } catch (e) {
                tampon.length = once;
                throw e;
              }
            }
          : v;
    }
    return sarili as CariStore;
    // Kapsam sabittir; durum değişse de düzenlenen kopya korunur.
  }, [kapsam]); // eslint-disable-line react-hooks/exhaustive-deps
  if (kapsam.engel !== null || !store) return <>{engelde(kapsam.engel ?? 'Kayıt bulunamadı.')}</>;
  return (
    <DuzenlenenIslemCtx.Provider value={islemId}>
      <Ctx.Provider value={store}>{children}</Ctx.Provider>
    </DuzenlenenIslemCtx.Provider>
  );
}

/** Ham depo (durum + dispatch); belge işlemleri gibi düzenleme kapsamından bağımsız yazmalar için. */
export function useHamDepo(): HamDepo {
  const v = useContext(HamCtx);
  if (!v) throw new Error('useHamDepo, CariStoreProvider içinde kullanılmalı.');
  return v;
}

/** Düzenleme kipindeyse düzenlenen işlemin kimliği. */
export const useDuzenlenenIslem = () => useContext(DuzenlenenIslemCtx);


export function useCariStore(): CariStore {
  const v = useContext(Ctx);
  if (!v) throw new Error('useCariStore, CariStoreProvider içinde kullanılmalı.');
  return v;
}

/** Çalışma yılı: seçili yıl, yıl listesi, yıl seçimi ve devir. */
export function useCalismaYili(): CalismaYiliDurumu {
  const v = useContext(YilCtx);
  if (!v) throw new Error('useCalismaYili, CariStoreProvider içinde kullanılmalı.');
  return v;
}
