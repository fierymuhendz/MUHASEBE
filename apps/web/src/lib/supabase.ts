/**
 * Bulut (Supabase) bağlantısı.
 *
 * `VITE_SUPABASE_URL` ve `VITE_SUPABASE_ANON_KEY` tanımlıysa uygulama BULUT modunda çalışır:
 * giriş Supabase Auth ile, veriler kayıt tablolarında (bkz. `data/satirlar.ts`), belgeler `belgeler` deposunda tutulur ve
 * her tarayıcı/cihaz aynı veriyi görür. Tanımlı değilse eski davranış (tarayıcıda yerel veri) sürer.
 * Kurulum: `supabase/kurulum.sql`. Anon/publishable anahtar herkese açık olabilir; güvenlik RLS kurallarındadır.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const URL_ = import.meta.env.VITE_SUPABASE_URL?.trim();
const ANAHTAR = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

export const BULUT_MODU = Boolean(URL_ && ANAHTAR);

let istemci: SupabaseClient | null = null;
/** Supabase istemcisi (yalnızca bulut modunda çağrılır). */
export function supabase(): SupabaseClient {
  if (!BULUT_MODU) throw new Error('Bulut bağlantısı yapılandırılmamış.');
  istemci ??= createClient(URL_!, ANAHTAR!, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: 'muhasebe.bulut.oturum' },
  });
  return istemci;
}

/** Oturum açmadan, ayrı bir istemciyle (yönetici yeni kullanıcı eklerken kendi oturumu bozulmasın). */
export function geciciIstemci(): SupabaseClient {
  return createClient(URL_!, ANAHTAR!, { auth: { persistSession: false, autoRefreshToken: false, storageKey: 'muhasebe.bulut.gecici' } });
}

/** Supabase hata nesnesini Türkçe mesaja çevirir. */
export function bulutHatasi(e: unknown, varsayilan = 'Bulut sunucusuna ulaşılamadı.'): Error {
  const m = (e as { message?: string } | null)?.message ?? '';
  if (/invalid login credentials/i.test(m)) return new Error('Kullanıcı adı veya şifre hatalı');
  if (/email not confirmed/i.test(m)) {
    return new Error('Bu hesap e-posta doğrulaması bekliyor. Yönetici Supabase panelinde "Confirm email" seçeneğini kapatıp kurulum betiğini (supabase/kurulum.sql) yeniden çalıştırmalı.');
  }
  if (/error sending confirmation|email address .* is invalid|email_address_invalid|email rate limit/i.test(m)) {
    return new Error('Supabase panelinde e-posta doğrulaması açık. Authentication → Sign In / Providers → Email bölümünde "Confirm email" seçeneğini kapatıp Save deyin, sonra tekrar deneyin.');
  }
  if (/already registered|already been registered/i.test(m)) return new Error('Bu kullanıcı adıyla kayıtlı bir kullanıcı zaten var');
  if (/password should be at least/i.test(m)) return new Error('Şifre çok kısa');
  if (/signups not allowed|signup is disabled/i.test(m)) return new Error('Yeni kullanıcı kaydı Supabase panelinde kapalı. Kullanıcıyı panelden (Authentication → Add user) ekleyin, sonra burada onaylayın.');
  if (/failed to fetch|network/i.test(m)) return new Error('İnternet bağlantısı yok ya da sunucuya ulaşılamıyor.');
  return new Error(m ? `${varsayilan} (${m})` : varsayilan);
}
