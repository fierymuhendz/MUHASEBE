/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** "true" ise sunucusuz demo girişi (GitHub Pages) kullanılır. */
  readonly VITE_DEMO_AUTH?: string;
  /** "true" ise uygulama örnek veriler olmadan boş açılır. */
  readonly VITE_BOS_VERI?: string;
}
