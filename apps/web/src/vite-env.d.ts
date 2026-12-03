/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** "true" ise sunucusuz demo girişi (GitHub Pages) kullanılır. */
  readonly VITE_DEMO_AUTH?: string;
  /** "true" ise uygulama örnek veriler olmadan boş açılır. */
  readonly VITE_BOS_VERI?: string;
  /** Supabase proje adresi; anahtarla birlikte tanımlıysa veriler bulutta tutulur. */
  readonly VITE_SUPABASE_URL?: string;
  /** Supabase anon / publishable anahtarı (herkese açık olabilir). */
  readonly VITE_SUPABASE_ANON_KEY?: string;
}
