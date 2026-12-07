import { useRef } from 'react';

/**
 * Form değerleri ilk görüntülenen halinden farklıysa true döner (Modal `kirli` özelliği için).
 * Değerleri düz (JSON'a çevrilebilir) bir nesne/dizi olarak verin.
 */
export function useKirli(degerler: unknown): boolean {
  const simdi = JSON.stringify(degerler);
  const ilk = useRef(simdi);
  return simdi !== ilk.current;
}
