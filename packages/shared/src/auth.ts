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
  /** Bulut modunda: hesap açılmış ama yönetici henüz onaylamamış (veri göremez). */
  onayBekliyor?: boolean;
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

/** E-postayı karşılaştırma için normalleştirir (baştaki/sondaki boşluk, büyük harf). */
export function epostaNormal(eposta: string): string {
  return eposta.trim().toLocaleLowerCase('en-US');
}

/**
 * Giriş ekranındaki girdi bu e-postaya mı ait? Tam e-posta ya da yalnızca "@" öncesi
 * (ör. "admin") kabul edilir; mobil klavyelerde e-posta yazmak zahmetli olduğu için.
 */
export function girisEslesir(girdi: string, eposta: string): boolean {
  const g = epostaNormal(girdi);
  if (!g) return false;
  return g.includes('@') ? g === eposta : eposta.split('@')[0] === g;
}
