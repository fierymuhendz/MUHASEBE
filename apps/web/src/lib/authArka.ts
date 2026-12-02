/**
 * Kimlik doğrulama arka ucu. İki uygulaması var:
 *  - API (varsayılan): /api/auth uçları; şifre sunucuda scrypt ile özetlenir, token HMAC imzalıdır.
 *  - Demo (VITE_DEMO_AUTH=true): backend'in olmadığı statik yayın (GitHub Pages) içindir.
 *    Kullanıcılar bu tarayıcının localStorage'ında PBKDF2 özetli şifreyle tutulur.
 *    GERÇEK GÜVENLİK SAĞLAMAZ; yalnızca arayüzü denemek içindir.
 */
import {
  epostaNormal,
  girisEslesir,
  SIFRE_MIN_UZUNLUK,
  type GirisYanit,
  type Kullanici,
  type KullaniciOlusturIstek,
  type Paginated,
  type SifreDegistirIstek,
} from '@muhasebe/shared';
import { api } from './api';
import { tokenOku } from './oturum';

export interface AuthArka {
  demo: boolean;
  giris(eposta: string, sifre: string): Promise<GirisYanit>;
  /** Token geçerliyse kullanıcıyı, değilse null döner. */
  ben(): Promise<Kullanici | null>;
  cikis(): Promise<void>;
  sifreDegistir(istek: SifreDegistirIstek): Promise<GirisYanit>;
  kullanicilar(): Promise<Kullanici[]>;
  kullaniciEkle(istek: KullaniciOlusturIstek): Promise<Kullanici>;
  kullaniciSil(id: string): Promise<void>;
}

/* ------------------------------------------------------------------ */
/* API                                                                 */
/* ------------------------------------------------------------------ */

const apiArka: AuthArka = {
  demo: false,
  giris: (eposta, sifre) => api<GirisYanit>('/auth/giris', { method: 'POST', body: JSON.stringify({ eposta, sifre }) }),
  async ben() {
    try {
      return await api<Kullanici>('/auth/ben');
    } catch (e) {
      if ((e as { status?: number }).status === 401) return null;
      throw e;
    }
  },
  async cikis() {
    await api('/auth/cikis', { method: 'POST' }).catch(() => undefined);
  },
  sifreDegistir: (istek) => api<GirisYanit>('/auth/sifre-degistir', { method: 'POST', body: JSON.stringify(istek) }),
  kullanicilar: async () => (await api<Paginated<Kullanici>>('/auth/kullanicilar')).items,
  kullaniciEkle: (istek) => api<Kullanici>('/auth/kullanicilar', { method: 'POST', body: JSON.stringify(istek) }),
  kullaniciSil: (id) => api<void>(`/auth/kullanicilar/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};

/* ------------------------------------------------------------------ */
/* Demo (yalnızca tarayıcı)                                            */
/* ------------------------------------------------------------------ */

const DEMO_ADMIN = { eposta: 'admin@muhasebe.local', adSoyad: 'Sistem Yöneticisi', sifre: '123456' };
const K_KULLANICI = 'muhasebe.demo.kullanicilar';
const K_OTURUM = 'muhasebe.demo.oturumlar';
const OTURUM_MS = 12 * 3600_000;

interface DemoKayit extends Kullanici {
  tuz: string;
  ozet: string;
}
type Oturumlar = Record<string, { id: string; bitis: number }>;

const oku = <T,>(k: string, yedek: T): T => {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : yedek;
  } catch {
    return yedek;
  }
};
const yaz = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* depolama kapalı: oturum yalnızca bellekte kalır */
  }
};

const hex = (b: ArrayBuffer | Uint8Array) =>
  [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');

async function ozetle(sifre: string, tuzHex: string): Promise<string> {
  const anahtar = await crypto.subtle.importKey('raw', new TextEncoder().encode(sifre), 'PBKDF2', false, ['deriveBits']);
  const tuz = new Uint8Array(tuzHex.match(/../g)!.map((h) => parseInt(h, 16)));
  const bitler = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: tuz, iterations: 100_000 }, anahtar, 256);
  return hex(bitler);
}

/** crypto.randomUUID eski mobil tarayıcılarda (iOS 15.3 ve öncesi) yok; getRandomValues her yerde var. */
function yeniKimlik(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = hex(b);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

async function kayitOlustur(i: KullaniciOlusturIstek): Promise<DemoKayit> {
  const tuz = hex(crypto.getRandomValues(new Uint8Array(16)));
  return {
    id: yeniKimlik(),
    eposta: epostaNormal(i.eposta),
    adSoyad: i.adSoyad.trim(),
    rol: i.rol,
    sifreDegistirilmeli: true,
    olusturma: new Date().toISOString(),
    tuz,
    ozet: await ozetle(i.sifre, tuz),
  };
}

async function demoKullanicilar(): Promise<DemoKayit[]> {
  let liste = oku<DemoKayit[]>(K_KULLANICI, []);
  if (liste.length === 0) {
    liste = [await kayitOlustur({ ...DEMO_ADMIN, rol: 'admin' })];
    yaz(K_KULLANICI, liste);
  }
  return liste;
}

const disa = ({ tuz: _t, ozet: _o, ...k }: DemoKayit): Kullanici => k;
const hata = (mesaj: string) => new Error(mesaj);

function oturumAc(k: DemoKayit): GirisYanit {
  const token = hex(crypto.getRandomValues(new Uint8Array(24)));
  const bitis = Date.now() + OTURUM_MS;
  const oturumlar = oku<Oturumlar>(K_OTURUM, {});
  for (const [t, o] of Object.entries(oturumlar)) if (o.bitis < Date.now()) delete oturumlar[t];
  oturumlar[token] = { id: k.id, bitis };
  yaz(K_OTURUM, oturumlar);
  return { token, bitis: new Date(bitis).toISOString(), kullanici: disa(k) };
}

async function aktifKayit(): Promise<DemoKayit | null> {
  const token = tokenOku();
  if (!token) return null;
  const o = oku<Oturumlar>(K_OTURUM, {})[token];
  if (!o || o.bitis < Date.now()) return null;
  return (await demoKullanicilar()).find((k) => k.id === o.id) ?? null;
}

async function adminGerekli(): Promise<DemoKayit> {
  const k = await aktifKayit();
  if (!k) throw hata('Bu işlem için giriş yapmalısınız');
  if (k.rol !== 'admin') throw hata('Bu işlem için yönetici yetkisi gerekli');
  return k;
}

const demoArka: AuthArka = {
  demo: true,
  async giris(eposta, sifre) {
    await new Promise((r) => setTimeout(r, 300));
    const uyanlar = (await demoKullanicilar()).filter((x) => girisEslesir(eposta, x.eposta));
    const k = uyanlar.length === 1 ? uyanlar[0] : undefined;
    if (!k || (await ozetle(sifre, k.tuz)) !== k.ozet) throw hata('E-posta adresi veya şifre hatalı');
    return oturumAc(k);
  },
  async ben() {
    const k = await aktifKayit();
    return k ? disa(k) : null;
  },
  async cikis() {
      const token = tokenOku();
    const oturumlar = oku<Oturumlar>(K_OTURUM, {});
    if (token) delete oturumlar[token];
    yaz(K_OTURUM, oturumlar);
  },
  async sifreDegistir({ mevcutSifre, yeniSifre }) {
    const k = await aktifKayit();
    if (!k) throw hata('Oturum geçersiz');
    if ((await ozetle(mevcutSifre, k.tuz)) !== k.ozet) throw hata('Mevcut şifre hatalı');
    if (yeniSifre.length < SIFRE_MIN_UZUNLUK) throw hata(`Şifre en az ${SIFRE_MIN_UZUNLUK} karakter olmalı`);
    if (mevcutSifre === yeniSifre) throw hata('Yeni şifre mevcut şifreden farklı olmalı');
    const liste = await demoKullanicilar();
    const tuz = hex(crypto.getRandomValues(new Uint8Array(16)));
    const yeni: DemoKayit = { ...k, tuz, ozet: await ozetle(yeniSifre, tuz), sifreDegistirilmeli: false };
    yaz(K_KULLANICI, liste.map((x) => (x.id === k.id ? yeni : x)));
    // Bu kullanıcının diğer oturumlarını kapat
    const oturumlar = oku<Oturumlar>(K_OTURUM, {});
    for (const [t, o] of Object.entries(oturumlar)) if (o.id === k.id) delete oturumlar[t];
    yaz(K_OTURUM, oturumlar);
    return oturumAc(yeni);
  },
  async kullanicilar() {
    await adminGerekli();
    return (await demoKullanicilar()).map(disa);
  },
  async kullaniciEkle(istek) {
    await adminGerekli();
    if (istek.sifre.length < SIFRE_MIN_UZUNLUK) throw hata(`Şifre en az ${SIFRE_MIN_UZUNLUK} karakter olmalı`);
    const liste = await demoKullanicilar();
    if (liste.some((x) => x.eposta === epostaNormal(istek.eposta))) {
      throw hata('Bu e-posta adresiyle kayıtlı bir kullanıcı zaten var');
    }
    const kayit = await kayitOlustur(istek);
    yaz(K_KULLANICI, [...liste, kayit]);
    return disa(kayit);
  },
  async kullaniciSil(id) {
    const ben = await adminGerekli();
    if (ben.id === id) throw hata('Kendi hesabınızı silemezsiniz');
    yaz(K_KULLANICI, (await demoKullanicilar()).filter((x) => x.id !== id));
  },
};

export const DEMO_MODU = import.meta.env.VITE_DEMO_AUTH === 'true';
export const authArka: AuthArka = DEMO_MODU ? demoArka : apiArka;
