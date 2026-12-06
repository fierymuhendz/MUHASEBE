/**
 * Firma (şirket) seçimi: girişten sonra, çalışma yılından önce seçilir. Her firmanın verisi tamamen ayrıdır
 * (bulutta `firma_id` + RLS, tarayıcıda ayrı anahtar); depo (`CariStoreProvider`) seçili firmanın verisiyle açılır.
 * Seçim sekme oturumu boyunca saklanır (sessionStorage); her girişte yeniden sorulur.
 * Kullanıcının girebileceği firmalar arka uçtan gelir (yönetici: hepsi); yetkisi olmayan bir firma seçili
 * kalmışsa seçim yok sayılır.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { VARSAYILAN_FIRMA, firmaKimlikMi, type Firma, type FirmaKimlik } from '@muhasebe/shared';
import { useAuth } from '@/auth/AuthContext';
import { authArka } from '@/lib/authArka';
import { aktifYilAyarla } from './calismaYili';

const ANAHTAR = 'muhasebe.firma';
let aktif: FirmaKimlik | null = oku();

function oku(): FirmaKimlik | null {
  try {
    const v = sessionStorage.getItem(ANAHTAR);
    return firmaKimlikMi(v) ? v : null;
  } catch {
    return null;
  }
}

/** Seçili firma (depo ve belge yolları için); seçilmemişse null. */
export function aktifFirma(): FirmaKimlik | null {
  return aktif;
}

function aktifFirmaAyarla(f: FirmaKimlik | null) {
  aktif = f;
  try {
    if (f) sessionStorage.setItem(ANAHTAR, f);
    else sessionStorage.removeItem(ANAHTAR);
  } catch {
    /* gizli sekme vb. */
  }
}

/**
 * Bulut belge deposundaki dosya yolu: firma klasörü + belge kimliği. Firma ayrımından önce yüklenen
 * dosyalar klasörsüzdür ve Merkez'e aittir; Merkez bu yüzden klasörsüz yolu kullanmaya devam eder.
 */
export function belgeYolu(id: string, firma: FirmaKimlik | null = aktif): string {
  if (!firma) throw new Error('Önce firma seçin.');
  return firma === VARSAYILAN_FIRMA ? id : `${firma}/${id}`;
}

export interface FirmaDurumu {
  /** Seçili ve yetkili olunan firma (yetki listesi gelmeden ya da seçim yokken null). */
  firma: FirmaKimlik | null;
  /** Girilebilen firmalar; null = yükleniyor. */
  firmalar: Firma[] | null;
  hata: string | null;
  /** Firma seçer (null: seçim temizlenir). Firma değişince çalışma yılı yeniden sorulur. */
  firmaSec(f: FirmaKimlik | null): void;
  /** Kullanıcının seçili firmada yalnızca görüntüleme yetkisi var (değişiklik yapamaz; sunucu da reddeder). */
  saltOkunur: boolean;
}

const FirmaCtx = createContext<FirmaDurumu | null>(null);

export function FirmaProvider({ children }: { children: ReactNode }) {
  const { kullanici } = useAuth();
  const [secili, setSecili] = useState<FirmaKimlik | null>(aktif);
  const [firmalar, setFirmalar] = useState<Firma[] | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const yetkiAnahtari = kullanici ? `${kullanici.id}|${kullanici.rol}|${(kullanici.firmalar ?? []).join(',')}|${(kullanici.saltOkunur ?? []).join(',')}` : '';

  useEffect(() => {
    setFirmalar(null);
    setHata(null);
    if (!kullanici) return;
    let iptal = false;
    authArka
      .erisilenFirmalar(kullanici)
      .then((l) => !iptal && setFirmalar(l))
      .catch((e: unknown) => {
        if (iptal) return;
        setHata(e instanceof Error ? e.message : 'Firmalar alınamadı');
        setFirmalar([]);
      });
    return () => {
      iptal = true;
    };
    // Yalnızca kullanıcı ya da yetkileri değişince yeniden yüklenir.
  }, [yetkiAnahtari]); // eslint-disable-line react-hooks/exhaustive-deps

  const firmaSec = useCallback((f: FirmaKimlik | null) => {
    if (f !== aktif || !f) aktifYilAyarla(null); // her firmanın yılları ayrıdır
    aktifFirmaAyarla(f);
    setSecili(f);
  }, []);

  // Yetkisi olmayan (ya da kaldırılmış) bir firma seçili kalmışsa seçimi temizle.
  useEffect(() => {
    if (firmalar && secili && !firmalar.some((x) => x.id === secili)) firmaSec(null);
  }, [firmalar, secili, firmaSec]);

  const firma = secili && firmalar?.some((x) => x.id === secili) ? secili : null;
  const saltOkunur = !!firma && kullanici?.rol !== 'admin' && !!kullanici?.saltOkunur?.includes(firma);
  const deger = useMemo(() => ({ firma, firmalar, hata, firmaSec, saltOkunur }), [firma, firmalar, hata, firmaSec, saltOkunur]);
  return <FirmaCtx.Provider value={deger}>{children}</FirmaCtx.Provider>;
}

export function useFirma(): FirmaDurumu {
  const v = useContext(FirmaCtx);
  if (!v) throw new Error('useFirma, FirmaProvider içinde kullanılmalı.');
  return v;
}
