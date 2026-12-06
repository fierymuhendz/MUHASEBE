import { ayniKisayol, useKisayollar, type Kisayol } from '@/lib/kisayol';
import { KISAYOL } from '@/lib/kisayolHaritasi';

interface Secenek<T extends string> {
  /** false iken (ör. pencere açık) hiçbir kısayol çalışmaz. */
  etkin: boolean;
  /** Kayıt/hesap yokken yalnızca "yeni" çalışır. */
  islemlerAcik?: boolean;
  islemler?: Record<T, Kisayol>;
  islemAc?: (t: T) => void;
  yeni?: () => void;
  ara?: () => void;
  yardim?: () => void;
  duzenle?: () => void;
  /** 1–9: kasalar / hesaplar arasında geçiş. */
  sira?: { adet: number; sec: (i: number) => void };
}

/** Kasa / banka / cari kartı / liste sayfalarında ortak kısayol bağlantısı (haritası `lib/kisayolHaritasi.ts`). */
export function useIslemKisayollari<T extends string>(s: Secenek<T>) {
  useKisayollar((k) => {
    if (s.yeni && ayniKisayol(k, KISAYOL.yeni)) return s.yeni;
    if (s.islemlerAcik === false) return undefined;
    if (s.yardim && ayniKisayol(k, KISAYOL.yardim)) return s.yardim;
    if (s.ara && ayniKisayol(k, KISAYOL.ara)) return s.ara;
    if (s.duzenle && ayniKisayol(k, KISAYOL.duzenle)) return s.duzenle;
    if (s.sira && s.sira.adet > 1) {
      const i = /^[1-9]$/.test(k.tus) ? Number(k.tus) - 1 : -1;
      if (i >= 0 && i < s.sira.adet) return () => s.sira!.sec(i);
    }
    if (s.islemler && s.islemAc) {
      const t = (Object.keys(s.islemler) as T[]).find((x) => ayniKisayol(k, s.islemler![x]));
      if (t) return () => s.islemAc!(t);
    }
    return undefined;
  }, s.etkin);
}
