import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  DATABASE_URL: z.string().optional(),
  /** Token imzalama anahtarı. Üretimde en az 32 karakterlik gizli bir değer zorunlu. */
  AUTH_SECRET: z.string().min(32).optional(),
  /** Token geçerlilik süresi (saat). */
  AUTH_TOKEN_SAAT: z.coerce.number().int().positive().default(12),
  /** Uygulama ilk açıldığında oluşturulan yönetici hesabı. */
  ADMIN_EPOSTA: z.email().default('admin@muhasebe.local'),
  ADMIN_SIFRE: z.string().min(6).default('123456'),
  ADMIN_AD: z.string().default('Sistem Yöneticisi'),
});

export type Env = z.infer<typeof EnvSchema> & { AUTH_SECRET: string };

const parsed = EnvSchema.parse(process.env);

if (parsed.NODE_ENV === 'production' && !parsed.AUTH_SECRET) {
  throw new Error('Üretimde AUTH_SECRET ortam değişkeni (en az 32 karakter) tanımlanmalı.');
}
if (parsed.NODE_ENV === 'production' && parsed.ADMIN_SIFRE === '123456') {
  console.warn(
    '[UYARI] Yönetici varsayılan şifreyle (123456) oluşturuluyor. Üretimde ADMIN_SIFRE tanımlayın ve ilk girişte şifreyi değiştirin.',
  );
}

export const env: Env = {
  ...parsed,
  // Geliştirmede anahtar verilmezse her açılışta rastgele üretilir (yeniden başlatınca oturumlar düşer).
  AUTH_SECRET: parsed.AUTH_SECRET ?? randomBytes(32).toString('hex'),
};
