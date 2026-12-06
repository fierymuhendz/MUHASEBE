/* Hızlı işlemler: `?yeni=<değer>` ile açılan sayfa ilgili formu hemen açar, parametre adres çubuğundan silinir. */
import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';

export function useYeniParam(ac: (deger: string) => void) {
  const [params, setParams] = useSearchParams();
  const deger = params.get('yeni');
  const acRef = useRef(ac);
  acRef.current = ac;
  useEffect(() => {
    if (!deger) return;
    acRef.current(deger);
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        n.delete('yeni');
        return n;
      },
      { replace: true },
    );
  }, [deger, setParams]);
}
