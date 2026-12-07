/** Kimlik doğrulama ve kullanıcı yönetimi için ortak tipler. */
import type { FirmaKimlik } from './firma.js';

export type KullaniciRol = 'admin' | 'kullanici';

export const KULLANICI_ROL_ETIKET: Record<KullaniciRol, string> = {
  admin: 'Yönetici',
  kullanici: 'Kullanıcı',
};

/** Şifre en az bu kadar karakter olmalı (test ortamı için düşük tutuldu). */
export const SIFRE_MIN_UZUNLUK = 8;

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
  /**
   * Girebileceği firmalar (yönetici tüm firmalara girer; bu alan yalnızca kullanıcılar için anlamlıdır).
   * Yalnızca yönetici kullanıcı listesinde ve oturumdaki kullanıcının kendi kaydında dolu gelir.
   */
  firmalar?: FirmaKimlik[];
  /** `firmalar` içinden yalnızca görüntüleyebildiği (değiştiremediği) firmalar. */
  saltOkunur?: FirmaKimlik[];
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
  /** Kullanıcı rolündeyse girebileceği firmalar. */
  firmalar?: FirmaKimlik[];
  /** Bu firmalardan yalnızca görüntüleyebileceği olanlar. */
  saltOkunur?: FirmaKimlik[];
}

/** E-postayı karşılaştırma için normalleştirir (baştaki/sondaki boşluk, büyük harf). */
export function epostaNormal(eposta: string): string {
  return eposta.trim().toLocaleLowerCase('en-US');
}

/**
 * Kullanıcı adıyla açılan hesapların arka planda kullandığı sahte e-posta alan adı.
 * `.invalid` (RFC 2606) hiçbir zaman gerçek bir posta sunucusuna gitmez; e-posta gönderilmez.
 */
export const KULLANICI_ALAN_ADI = 'kullanici.muhasebe.invalid';

/** Kullanıcı adında izin verilen karakterler (Türkçe harfler önceden İngilizce karşılığına çevrilir). */
export const KULLANICI_ADI_DESEN = /^[a-z0-9][a-z0-9._-]{1,29}$/;

const TR_HARF: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };

/** Kullanıcı adını normalleştirir: boşluk kırpılır, küçük harfe çevrilir, Türkçe harfler sadeleşir ("Ayşe" → "ayse"). */
export function kullaniciAdiNormal(ad: string): string {
  return ad
    .trim()
    .replace(/İ/g, 'i')
    .replace(/I/g, 'i')
    .toLocaleLowerCase('tr-TR')
    .replace(/[çğıöşüâîû]/g, (h) => TR_HARF[h] ?? h);
}

/** Kullanıcı adı geçerli mi? (3-30 karakter; harf, rakam, nokta, tire, alt çizgi) */
export function kullaniciAdiGecerli(ad: string): boolean {
  return KULLANICI_ADI_DESEN.test(kullaniciAdiNormal(ad));
}

/**
 * Giriş/kayıt girdisini arka plandaki e-postaya çevirir. "@" içeriyorsa gerçek e-postadır;
 * değilse kullanıcı adıdır ve `ad@kullanici.muhasebe.invalid` olur.
 */
export function girisEpostasi(girdi: string): string {
  return girdi.includes('@') ? epostaNormal(girdi) : `${kullaniciAdiNormal(girdi)}@${KULLANICI_ALAN_ADI}`;
}

/** Ekranda gösterilecek ad: kullanıcı adıyla açılmış hesapta kullanıcı adı, değilse e-posta. */
export function kullaniciAdiGoster(eposta: string): string {
  const son = `@${KULLANICI_ALAN_ADI}`;
  return eposta.endsWith(son) ? eposta.slice(0, -son.length) : eposta;
}

/**
 * Giriş ekranındaki girdi bu e-postaya mı ait? Tam e-posta ya da yalnızca kullanıcı adı
 * ("@" öncesi, ör. "admin") kabul edilir.
 */
export function girisEslesir(girdi: string, eposta: string): boolean {
  if (!girdi.trim()) return false;
  if (girdi.includes('@')) return epostaNormal(girdi) === eposta;
  const ad = kullaniciAdiNormal(girdi);
  return eposta.split('@')[0] === ad || eposta.split('@')[0] === epostaNormal(girdi);
}
