import { randomUUID } from 'node:crypto';
import {
  epostaNormal,
  girisEslesir,
  type GirisYanit,
  type Kullanici,
  type KullaniciOlusturIstek,
} from '@muhasebe/shared';
import { env } from '../../config/env.js';
import { HttpError } from '../../middleware/error.js';
import { sifreDogrula, sifreOzetle, tokenCoz, tokenUret } from './sifre.js';

/**
 * Kullanıcı deposu. Veritabanı (Aşama 2) gelene kadar bellekte tutulur:
 * API yeniden başlatılınca admin dışındaki kullanıcılar ve şifre değişiklikleri sıfırlanır.
 */
interface KullaniciKayit extends Kullanici {
  sifreOzet: string;
  /** Token sürümü: şifre değişince artar, eski oturumlar düşer. */
  tokenSurum: number;
}

const kullanicilar = new Map<string, KullaniciKayit>();
let hazir: Promise<void> | null = null;

/** Ortamdan gelen yönetici hesabını (yoksa) oluşturur. */
function hazirla(): Promise<void> {
  hazir ??= (async () => {
    if (kullanicilar.size > 0) return;
    await ekle({ eposta: env.ADMIN_EPOSTA, adSoyad: env.ADMIN_AD, sifre: env.ADMIN_SIFRE, rol: 'admin' }, true);
  })();
  return hazir;
}

function disaAktar(k: KullaniciKayit): Kullanici {
  const { sifreOzet: _s, tokenSurum: _t, ...kullanici } = k;
  return kullanici;
}

/** Giriş için: tam e-posta ya da "@" öncesi kısım. Birden çok kullanıcıya uyuyorsa eşleşme yok sayılır. */
function girisIcinBul(girdi: string): KullaniciKayit | undefined {
  const uyanlar = [...kullanicilar.values()].filter((k) => girisEslesir(girdi, k.eposta));
  return uyanlar.length === 1 ? uyanlar[0] : undefined;
}

function epostaIleBul(eposta: string): KullaniciKayit | undefined {
  const e = epostaNormal(eposta);
  for (const k of kullanicilar.values()) if (k.eposta === e) return k;
  return undefined;
}

async function ekle(istek: KullaniciOlusturIstek, sifreDegistirilmeli: boolean): Promise<KullaniciKayit> {
  if (epostaIleBul(istek.eposta)) {
    throw new HttpError(409, 'EPOSTA_KAYITLI', 'Bu e-posta adresiyle kayıtlı bir kullanıcı zaten var');
  }
  const kayit: KullaniciKayit = {
    id: randomUUID(),
    eposta: epostaNormal(istek.eposta),
    adSoyad: istek.adSoyad.trim(),
    rol: istek.rol,
    sifreDegistirilmeli,
    olusturma: new Date().toISOString(),
    sifreOzet: await sifreOzetle(istek.sifre),
    tokenSurum: 1,
  };
  kullanicilar.set(kayit.id, kayit);
  return kayit;
}

/* ------------------------------------------------------------------ */
/* Kaba kuvvet koruması: art arda 5 hatalı denemede 1 dakika kilit      */
/* ------------------------------------------------------------------ */

const MAKS_HATALI = 5;
const KILIT_MS = 60_000;
const hataliDenemeler = new Map<string, { sayi: number; kilitBitis: number }>();

function kilitKontrol(eposta: string) {
  const d = hataliDenemeler.get(eposta);
  if (d && d.kilitBitis > Date.now()) {
    throw new HttpError(429, 'COK_FAZLA_DENEME', 'Çok fazla hatalı deneme. Lütfen bir dakika sonra tekrar deneyin.');
  }
}

function hataliKaydet(eposta: string) {
  const d = hataliDenemeler.get(eposta) ?? { sayi: 0, kilitBitis: 0 };
  d.sayi += 1;
  if (d.sayi >= MAKS_HATALI) {
    d.sayi = 0;
    d.kilitBitis = Date.now() + KILIT_MS;
  }
  hataliDenemeler.set(eposta, d);
}

/* ------------------------------------------------------------------ */
/* Servis                                                              */
/* ------------------------------------------------------------------ */

function oturumAc(k: KullaniciKayit): GirisYanit {
  const { token, exp } = tokenUret(
    { sub: k.id, rol: k.rol, ver: k.tokenSurum },
    env.AUTH_SECRET,
    env.AUTH_TOKEN_SAAT * 3600,
  );
  return { token, bitis: new Date(exp * 1000).toISOString(), kullanici: disaAktar(k) };
}

export const authService = {
  async giris(eposta: string, sifre: string): Promise<GirisYanit> {
    await hazirla();
    const anahtar = epostaNormal(eposta);
    kilitKontrol(anahtar);
    const k = girisIcinBul(anahtar);
    // Kullanıcı yoksa da özet hesaplanır ki yanıt süresi kullanıcı varlığını ele vermesin.
    const dogru = k ? await sifreDogrula(sifre, k.sifreOzet) : (await sifreOzetle(sifre), false);
    if (!k || !dogru) {
      hataliKaydet(anahtar);
      throw new HttpError(401, 'GECERSIZ_GIRIS', 'E-posta adresi veya şifre hatalı');
    }
    hataliDenemeler.delete(anahtar);
    return oturumAc(k);
  },

  /** Bearer tokenı doğrular; geçerliyse kullanıcıyı döner. */
  async tokenKullanici(token: string): Promise<Kullanici | null> {
    await hazirla();
    const icerik = tokenCoz(token, env.AUTH_SECRET);
    if (!icerik) return null;
    const k = kullanicilar.get(icerik.sub);
    if (!k || k.tokenSurum !== icerik.ver) return null;
    return disaAktar(k);
  },

  async sifreDegistir(id: string, mevcutSifre: string, yeniSifre: string): Promise<GirisYanit> {
    const k = kullanicilar.get(id);
    if (!k) throw new HttpError(401, 'OTURUM_GECERSIZ', 'Oturum geçersiz');
    if (!(await sifreDogrula(mevcutSifre, k.sifreOzet))) {
      throw new HttpError(400, 'MEVCUT_SIFRE_HATALI', 'Mevcut şifre hatalı');
    }
    if (mevcutSifre === yeniSifre) {
      throw new HttpError(400, 'AYNI_SIFRE', 'Yeni şifre mevcut şifreden farklı olmalı');
    }
    k.sifreOzet = await sifreOzetle(yeniSifre);
    k.sifreDegistirilmeli = false;
    k.tokenSurum += 1;
    return oturumAc(k);
  },

  async listele(): Promise<Kullanici[]> {
    await hazirla();
    return [...kullanicilar.values()].map(disaAktar);
  },

  /** Yönetici yeni kullanıcı ekler; kullanıcı ilk girişte şifresini değiştirmeli. */
  async olustur(istek: KullaniciOlusturIstek): Promise<Kullanici> {
    await hazirla();
    return disaAktar(await ekle(istek, true));
  },

  async sil(id: string, isteyenId: string): Promise<void> {
    if (id === isteyenId) throw new HttpError(400, 'KENDINI_SILEMEZ', 'Kendi hesabınızı silemezsiniz');
    if (!kullanicilar.delete(id)) throw new HttpError(404, 'NOT_FOUND', 'Kullanıcı bulunamadı');
  },

  /** Yalnızca testler için: depoyu ilk haline döndürür. */
  _sifirla() {
    kullanicilar.clear();
    hataliDenemeler.clear();
    hazir = null;
  },
};
