/** Kimlik doğrulama ve kullanıcı yönetimi için ortak tipler. */

export type KullaniciRol = 'admin' | 'kullanici';

export const KULLANICI_ROL_ETIKET: Record<KullaniciRol, string> = {
  admin: 'Yönetici',
  kullanici: 'Kullanıcı',
};

/** Şifre en az bu kadar karakter olmalı (test ortamı için düşük tutuldu). */
export const SIFRE_MIN_UZUNLUK = 6;

/** Kullanıcının istemciye gönderilen hali (şifre özeti asla taşınmaz). */
export interface Kullanici {
  id: string;
  eposta: string;
  adSoyad: string;
  rol: KullaniciRol;
  /** Varsayılan/geçici şifreyle oluşturuldu; ilk fırsatta değiştirilmeli. */
  sifreDegistirilmeli: boolean;
  olusturma: string;
}

export interface GirisIstek {
  eposta: string;
  sifre: string;
}

export interface GirisYanit {
  token: string;
  /** Tokenın geçerlilik sonu (ISO). */
  bitis: string;
  kullanici: Kullanici;
}

export interface SifreDegistirIstek {
  mevcutSifre: string;
  yeniSifre: string;
}

export interface KullaniciOlusturIstek {
  eposta: string;
  adSoyad: string;
  sifre: string;
  rol: KullaniciRol;
}

/** E-postayı karşılaştırma için normalleştirir. */
export function epostaNormal(eposta: string): string {
  return eposta.trim().toLocaleLowerCase('en-US');
}
