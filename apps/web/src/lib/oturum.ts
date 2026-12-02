/**
 * Oturum tokenının tarayıcıda saklanması.
 * "Beni hatırla" seçiliyse localStorage (tarayıcı kapanınca da kalır), değilse sessionStorage.
 */
const ANAHTAR = 'muhasebe.oturum';

function guvenli<T>(fn: () => T, yedek: T): T {
  try {
    return fn();
  } catch {
    return yedek;
  }
}

export function tokenOku(): string | null {
  return guvenli(() => sessionStorage.getItem(ANAHTAR) ?? localStorage.getItem(ANAHTAR), null);
}

export function tokenYaz(token: string, hatirla: boolean) {
  guvenli(() => {
    tokenSil();
    (hatirla ? localStorage : sessionStorage).setItem(ANAHTAR, token);
  }, undefined);
}

/** Mevcut tokenı (hangi depodaysa) yenisiyle değiştirir. */
export function tokenGuncelle(token: string) {
  const hatirla = guvenli(() => localStorage.getItem(ANAHTAR) !== null, false);
  tokenYaz(token, hatirla);
}

export function tokenSil() {
  guvenli(() => {
    sessionStorage.removeItem(ANAHTAR);
    localStorage.removeItem(ANAHTAR);
  }, undefined);
}
