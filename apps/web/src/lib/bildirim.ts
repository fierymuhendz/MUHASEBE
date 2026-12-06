/*
 * Telefon bildirimleri ve uygulama simgesi rozeti.
 * Tercih ve "bugün bildirildi" bilgisi kendi anahtarlarında tutulur; muhasebe verisine dokunulmaz.
 * Bildirimler uygulama açıldığında / öne geldiğinde günde bir kez gösterilir (sunucudan anlık bildirim yok).
 */
import { useSyncExternalStore } from 'react';

const TERCIH = 'muhasebe.bildirim.tercih';
const SON = 'muhasebe.bildirim.son';
const BASE = import.meta.env.BASE_URL;

export const bildirimDestegi = () => typeof window !== 'undefined' && 'Notification' in window && 'serviceWorker' in navigator;

const guvenli = <T>(f: () => T, yedek: T): T => {
  try {
    return f();
  } catch {
    return yedek;
  }
};

const dinleyiciler = new Set<() => void>();
const bildir = () => dinleyiciler.forEach((f) => f());

/** `acik`: izin verildi ve kullanıcı açtı; `kapali`: kullanıcı kapattı ya da hiç açmadı; `engelli`: tarayıcıda izin reddedildi; `yok`: desteklenmiyor. */
export type BildirimDurumu = 'acik' | 'kapali' | 'engelli' | 'yok';

export function bildirimDurumu(): BildirimDurumu {
  if (!bildirimDestegi()) return 'yok';
  if (Notification.permission === 'denied') return 'engelli';
  const tercih = guvenli(() => localStorage.getItem(TERCIH), null);
  return Notification.permission === 'granted' && tercih === 'acik' ? 'acik' : 'kapali';
}

export function useBildirimDurumu() {
  return useSyncExternalStore(
    (f) => {
      dinleyiciler.add(f);
      return () => dinleyiciler.delete(f);
    },
    bildirimDurumu,
    () => 'yok' as BildirimDurumu,
  );
}

/** Bildirim gösterir (hizmet çalışanı üzerinden; telefonda tek yol budur). `url`: dokununca açılacak uygulama yolu. */
export async function bildirimGoster(baslik: string, govde: string, secenek: { url?: string; etiket?: string } = {}) {
  if (bildirimDurumu() !== 'acik') return false;
  const ayar: NotificationOptions = {
    body: govde,
    icon: `${BASE}icons/icon-192.png`,
    badge: `${BASE}icons/favicon-32.png`,
    tag: secenek.etiket,
    lang: 'tr',
    data: { url: (secenek.url ?? '/').replace(/^\//, '') },
  };
  try {
    const kayit = await navigator.serviceWorker.getRegistration(BASE);
    if (kayit) {
      await kayit.showNotification(baslik, ayar);
      return true;
    }
    new Notification(baslik, ayar);
    return true;
  } catch {
    return false;
  }
}

/** İzin ister; verilirse bildirimleri açar ve deneme bildirimi gösterir. */
export async function bildirimleriAc(): Promise<BildirimDurumu> {
  if (!bildirimDestegi()) return 'yok';
  const izin = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
  if (izin === 'granted') {
    guvenli(() => localStorage.setItem(TERCIH, 'acik'), undefined);
    // Yeni açıldı: bugünkü hatırlatma yeniden gösterilebilsin.
    guvenli(() => localStorage.removeItem(SON), undefined);
    bildir();
    await bildirimGoster('Bildirimler açık', 'Vadesi gelen tahsilat, ödeme ve çekler için her gün hatırlatma alacaksınız.', { etiket: 'deneme' });
  } else bildir();
  return bildirimDurumu();
}

export function bildirimleriKapat() {
  guvenli(() => localStorage.setItem(TERCIH, 'kapali'), undefined);
  rozetAyarla(0);
  bildir();
}

/** Bugün bu anahtar (firma|yıl) için bildirim gösterildi mi; gösterilmediyse işaretler ve true döner. */
export function bugunIlkMi(anahtar: string, bugun: string) {
  const kayit = guvenli(() => JSON.parse(localStorage.getItem(SON) ?? '{}') as Record<string, string>, {});
  if (kayit[anahtar] === bugun) return false;
  kayit[anahtar] = bugun;
  guvenli(() => localStorage.setItem(SON, JSON.stringify(kayit)), undefined);
  return true;
}

/** Uygulama simgesindeki sayı rozeti (destekleyen telefon/bilgisayarlarda; 0 = kaldır). */
export function rozetAyarla(sayi: number) {
  const n = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
  if (!n.setAppBadge) return;
  (sayi > 0 ? n.setAppBadge(sayi) : (n.clearAppBadge?.() ?? Promise.resolve())).catch(() => {});
}
