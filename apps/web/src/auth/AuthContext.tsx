import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Kullanici, SifreDegistirIstek } from '@muhasebe/shared';
import { authArka } from '@/lib/authArka';
import { bulutYerelTemizle } from '@/data/bulutSenkron';
import { tokenGuncelle, tokenOku, tokenSil, tokenYaz } from '@/lib/oturum';

interface AuthDurum {
  /** undefined = oturum kontrol ediliyor */
  kullanici: Kullanici | null | undefined;
  demo: boolean;
  giris(eposta: string, sifre: string, hatirla: boolean): Promise<Kullanici>;
  cikis(): Promise<void>;
  sifreDegistir(istek: SifreDegistirIstek): Promise<void>;
}

const AuthCtx = createContext<AuthDurum | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [kullanici, setKullanici] = useState<Kullanici | null | undefined>(undefined);

  // Açılışta saklı tokenı doğrula
  useEffect(() => {
    if (!tokenOku()) {
      setKullanici(null);
      return;
    }
    authArka
      .ben()
      .then((k) => {
        if (!k) tokenSil();
        setKullanici(k);
      })
      .catch(() => setKullanici(null));
  }, []);

  const giris = useCallback(async (eposta: string, sifre: string, hatirla: boolean) => {
    const yanit = await authArka.giris(eposta, sifre);
    tokenYaz(yanit.token, hatirla);
    setKullanici(yanit.kullanici);
    return yanit.kullanici;
  }, []);

  const cikis = useCallback(async () => {
    await authArka.cikis();
    tokenSil();
    // Ortak bilgisayarda bir sonraki kişi önceki oturumun bekleyen değişikliklerini ve yedeklerini görmesin.
    bulutYerelTemizle();
    setKullanici(null);
  }, []);

  const sifreDegistir = useCallback(async (istek: SifreDegistirIstek) => {
    const yanit = await authArka.sifreDegistir(istek);
    tokenGuncelle(yanit.token);
    setKullanici(yanit.kullanici);
  }, []);

  const deger = useMemo(
    () => ({ kullanici, demo: authArka.demo, giris, cikis, sifreDegistir }),
    [kullanici, giris, cikis, sifreDegistir],
  );
  return <AuthCtx.Provider value={deger}>{children}</AuthCtx.Provider>;
}

export function useAuth(): AuthDurum {
  const ctx = useContext(AuthCtx);
  if (!ctx) throw new Error('useAuth, AuthProvider içinde kullanılmalı');
  return ctx;
}
