/*
 * Ana ekrana eklenen uygulama (PWA): hizmet çalışanı kaydı, "Uygulamayı yükle" önerisi, tam ekran algılama.
 * Hizmet çalışanı yalnızca yayın derlemesinde kaydedilir (geliştirmede önbellek karışmasın); veri depolarına dokunmaz (public/sw.js).
 */
import { useSyncExternalStore } from 'react';

const BASE = import.meta.env.BASE_URL;

/** Hizmet çalışanını kaydeder; bildirime dokununca gelen "git" mesajında `git(yol)` ile uygulama içinde sayfa açılır. */
export function pwaBaslat(git: (yol: string) => void) {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.addEventListener('message', (e: MessageEvent<{ tur?: string; url?: string }>) => {
    if (e.data?.tur !== 'git' || !e.data.url) return;
    const u = new URL(e.data.url);
    if (u.origin !== location.origin) return;
    const yol = u.pathname.startsWith(BASE) ? `/${u.pathname.slice(BASE.length)}` : u.pathname;
    git(yol + u.search);
  });
  if (!import.meta.env.PROD) return;
  const kaydet = () => navigator.serviceWorker.register(`${BASE}sw.js`, { scope: BASE }).catch(() => {});
  if (document.readyState === 'complete') kaydet();
  else window.addEventListener('load', kaydet, { once: true });
}

/** Uygulama ana ekrandan (tam ekran, tarayıcı çubuksuz) mı açıldı? */
export function tamEkranMi() {
  return matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/** iPhone/iPad (iPadOS kendini Mac gibi tanıtır; dokunmatik ekranla ayırt edilir). */
export function iosMu() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (/macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}

/* ---------------- Yükleme önerisi ---------------- */

interface YuklemeOlayi extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let bekleyenOlay: YuklemeOlayi | null = null;
let yuklendi = false;
const dinleyiciler = new Set<() => void>();
const bildir = () => dinleyiciler.forEach((f) => f());

if (typeof window !== 'undefined') {
  // Chrome/Edge/Android: tarayıcının kendi yükleme penceresini sonra açmak için olayı sakla.
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    bekleyenOlay = e as YuklemeOlayi;
    bildir();
  });
  window.addEventListener('appinstalled', () => {
    bekleyenOlay = null;
    yuklendi = true;
    bildir();
  });
}

/**
 * - `yuklu`: uygulama ana ekrandan açık ya da az önce yüklendi
 * - `yuklenebilir`: tarayıcı tek dokunuşla yüklemeyi destekliyor (`yukle()`)
 * - `ios`: Safari'de Paylaş → "Ana Ekrana Ekle" ile eklenir (elle)
 * - `elle`: tarayıcı menüsünden eklenebilir ya da desteklemiyor
 */
export type YuklemeDurumu = 'yuklu' | 'yuklenebilir' | 'ios' | 'elle';

function durum(): YuklemeDurumu {
  if (yuklendi || tamEkranMi()) return 'yuklu';
  if (bekleyenOlay) return 'yuklenebilir';
  return iosMu() ? 'ios' : 'elle';
}

export function useYukleme() {
  const d = useSyncExternalStore(
    (f) => {
      dinleyiciler.add(f);
      return () => dinleyiciler.delete(f);
    },
    durum,
    () => 'elle' as YuklemeDurumu,
  );
  const yukle = async () => {
    const olay = bekleyenOlay;
    if (!olay) return false;
    await olay.prompt();
    const { outcome } = await olay.userChoice;
    bekleyenOlay = null;
    bildir();
    return outcome === 'accepted';
  };
  return { durum: d, yukle };
}
