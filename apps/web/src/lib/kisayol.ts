import { useEffect, useRef } from 'react';

/**
 * Tek tuşlu klavye kısayolları (Gmail tarzı). Kısayol bir harf ve isteğe bağlı Shift'ten oluşur;
 * Ctrl/Alt/Cmd'li tuşlar tarayıcıya bırakılır. Yazı alanındayken veya bir pencere/menü açıkken çalışmaz.
 */
export interface Kisayol {
  /** Küçük harf, Türkçe karakterler sadeleştirilmiş: 'c' = C/Ç, 'o' = O/Ö, 'i' = I/İ/ı. */
  tus: string;
  shift?: boolean;
}

const SADELESTIR: Record<string, string> = { ç: 'c', ö: 'o', ü: 'u', ş: 's', ğ: 'g', ı: 'i', 'i̇': 'i' };

/** Basılan tuşu kısayol harfine çevirir (klavye düzeninden bağımsız: Q/F Türkçe ve İngilizce). */
export function tusHarfi(e: KeyboardEvent): string {
  const k = e.key.toLocaleLowerCase('tr-TR');
  return SADELESTIR[k] ?? k;
}

/** Kısayolun ekranda gösterilecek tuşları, ör. ['Shift', 'T']. */
export function kisayolTuslari(k: Kisayol): string[] {
  const harf = k.tus.toLocaleUpperCase('en-US');
  return k.shift ? ['Shift', harf] : [harf];
}

export function kisayolMetni(k: Kisayol): string {
  return kisayolTuslari(k).join('+');
}

function yaziAlaniMi(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el.isContentEditable) return true;
  return el.closest('input, textarea, select, [contenteditable="true"]') != null;
}

/** Açık pencere (Modal) veya sağ tık menüsü varken kısayollar devre dışı. */
function katmanAcik(): boolean {
  return document.querySelector('[role="dialog"], [role="menu"]') != null;
}

/**
 * Sayfa düzeyinde kısayol dinleyicisi. `eslestir` basılan kısayola karşılık bir işlem döndürürse
 * varsayılan davranış engellenir ve işlem çalışır. `etkin` false iken dinlemez.
 */
export function useKisayollar(eslestir: (k: Kisayol, e: KeyboardEvent) => (() => void) | undefined, etkin = true) {
  const ref = useRef(eslestir);
  useEffect(() => {
    ref.current = eslestir;
  });
  useEffect(() => {
    if (!etkin) return;
    function onKey(e: KeyboardEvent) {
      if (e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      if (yaziAlaniMi(e.target) || katmanAcik()) return;
      const tus = tusHarfi(e);
      if (tus.length !== 1) return;
      // Simge ve rakamlarda (?, /, 1) Shift klavye düzenine göre değişir (TR Q'da '/' = Shift+7); yok sayılır.
      const harf = /\p{L}/u.test(tus);
      const calistir = ref.current({ tus, shift: harf ? e.shiftKey || undefined : undefined }, e);
      if (!calistir) return;
      e.preventDefault();
      calistir();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [etkin]);
}

export const ayniKisayol = (a: Kisayol, b: Kisayol) => a.tus === b.tus && !!a.shift === !!b.shift;
