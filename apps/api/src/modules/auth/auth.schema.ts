import { z } from 'zod';
import { SIFRE_MIN_UZUNLUK } from '@muhasebe/shared';

const sifre = z.string().min(SIFRE_MIN_UZUNLUK, `Şifre en az ${SIFRE_MIN_UZUNLUK} karakter olmalı`).max(128);

export const GirisSchema = z.object({
  eposta: z.string().trim().min(1, 'Kullanıcı adı zorunlu'),
  sifre: z.string().min(1, 'Şifre zorunlu'),
});

export const SifreDegistirSchema = z.object({
  mevcutSifre: z.string().min(1, 'Mevcut şifre zorunlu'),
  yeniSifre: sifre,
});

export const KullaniciOlusturSchema = z.object({
  eposta: z.email('Geçerli bir e-posta girin'),
  adSoyad: z.string().trim().min(2, 'Ad soyad zorunlu').max(100),
  sifre,
  rol: z.enum(['admin', 'kullanici']).default('kullanici'),
});
