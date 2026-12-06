/** Cihaz özellikleri (dokunmatik ekran, dar ekran) için küçük yardımcılar. */

/** Birincil işaretçi parmak mı (telefon/tablet)? */
export function dokunmatik(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches === true;
}

/** Telefon genişliği (Tailwind `sm` kırılımının altı). */
export function darEkran(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(max-width: 639px)').matches === true;
}
