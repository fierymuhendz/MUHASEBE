/* Açık / koyu tema tercihi: tarayıcıda (localStorage) saklanır, <html> etiketine `dark` sınıfı ekler.
   Renk çevirileri `src/karanlik.css` içindedir. İlk boyamada titreme olmasın diye index.html'de aynı mantık satır içi çalışır. */
import { useSyncExternalStore } from 'react';

export type TemaTercihi = 'acik' | 'koyu' | 'sistem';
export const TEMA_ANAHTARI = 'muhasebe-tema';

const sistemSorgusu = () => window.matchMedia('(prefers-color-scheme: dark)');

function okuTercih(): TemaTercihi {
  try {
    const v = localStorage.getItem(TEMA_ANAHTARI);
    if (v === 'acik' || v === 'koyu' || v === 'sistem') return v;
  } catch {
    /* gizli sekme vb. */
  }
  return 'sistem';
}

function uygula(tercih: TemaTercihi) {
  const koyu = tercih === 'koyu' || (tercih === 'sistem' && sistemSorgusu().matches);
  document.documentElement.classList.toggle('dark', koyu);
  // Tarayıcı/telefon üst çubuğu rengi (açık temada marka mavisi; ana ekran uygulamasında durum çubuğu da bu renk).
  // Kullanıcı tercihi sistem temasını ezdiği için her iki (media'lı) etiket de güncellenir.
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', koyu ? '#0b1220' : '#1d4ed8'));
}

const dinleyiciler = new Set<() => void>();
let tercih: TemaTercihi = typeof window === 'undefined' ? 'acik' : okuTercih();

function bildir() {
  uygula(tercih);
  dinleyiciler.forEach((d) => d());
}

if (typeof window !== 'undefined') {
  uygula(tercih);
  sistemSorgusu().addEventListener('change', () => tercih === 'sistem' && bildir());
  // Başka sekmede değiştirilirse bu sekme de uysun.
  window.addEventListener('storage', (e) => {
    if (e.key === TEMA_ANAHTARI) {
      tercih = okuTercih();
      bildir();
    }
  });
}

export function temaSec(yeni: TemaTercihi) {
  tercih = yeni;
  try {
    localStorage.setItem(TEMA_ANAHTARI, yeni);
  } catch {
    /* saklanamazsa yalnızca bu oturumda geçerli olur */
  }
  bildir();
}

function abone(d: () => void) {
  dinleyiciler.add(d);
  return () => dinleyiciler.delete(d);
}

/** Seçili tercih ve o an uygulanan tema (sistem seçiliyse cihazın ayarına göre). */
export function useTema() {
  const secili = useSyncExternalStore(abone, () => tercih, () => 'acik' as TemaTercihi);
  const koyu = useSyncExternalStore(
    abone,
    () => document.documentElement.classList.contains('dark'),
    () => false,
  );
  return { tercih: secili, koyu, temaSec };
}
