/*
 * Ana ekrana eklenen uygulama (PWA): hizmet çalışanı kaydı, "Uygulamayı yükle" önerisi, tam ekran algılama.
 * Hizmet çalışanı yalnızca yayın derlemesinde kaydedilir (geliştirmede önbellek karışmasın); veri depolarına dokunmaz
 * (kaynak apps/web/sw/sw.js, derlemede dist/sw.js).
 */
import { useSyncExternalStore } from 'react';

const BASE = import.meta.env.BASE_URL;

let basladi = false;

/** Hizmet çalışanını kaydeder; bildirime dokununca gelen "git" mesajında `git(yol)` ile uygulama içinde sayfa açılır. */
export function pwaBaslat(git: (yol: string) => void) {
  if (basladi || !('serviceWorker' in navigator)) return;
  basladi = true;
  navigator.serviceWorker.addEventListener('message', (e: MessageEvent<{ tur?: string; url?: string }>) => {
    if (e.data?.tur !== 'git' || typeof e.data.url !== 'string') return;
    try {
      const u = new URL(e.data.url, location.href);
      if (u.origin !== location.origin) return;
      const yol = u.pathname.startsWith(BASE) ? `/${u.pathname.slice(BASE.length)}` : u.pathname;
      git(yol.replace(/^\/+/, '/') + u.search);
    } catch {
      /* bozuk adres: yok say */
    }
  });
  if (!import.meta.env.PROD) return;
  // Sayfa açıkken yeni sürüm kurulup devreye girdiyse kullanıcıya "Yenile" önerilir (kendiliğinden yenilenmez,
  // açık form ya da kaydedilmemiş değişiklik kaybolmasın).
  const ilkKontrol = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!ilkKontrol) return; // ilk kurulum: zaten en yeni sürüm açık
    yeniSurum = true;
    bildir();
  });
  const kaydet = () =>
    navigator.serviceWorker
      .register(`${BASE}sw.js`, { scope: BASE })
      .then((kayit) => {
        // Ana ekran uygulaması günlerce açık kalabilir: öne her gelişte yeni sürüm var mı bak.
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') kayit.update().catch(() => {});
        });
      })
      .catch(() => {});
  if (document.readyState === 'complete') kaydet();
  else window.addEventListener('load', kaydet, { once: true });
}

let yeniSurum = false;

/** Yeni sürüm devreye girdi mi (sayfa yenilenince kullanılır). */
export function useYeniSurum() {
  return useSyncExternalStore(
    (f) => {
      dinleyiciler.add(f);
      return () => dinleyiciler.delete(f);
    },
    () => yeniSurum,
    () => false,
  );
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
