/**
 * Kimlik doğrulama arka ucu. İki uygulaması var:
 *  - API (varsayılan): /api/auth uçları; şifre sunucuda scrypt ile özetlenir, token HMAC imzalıdır.
 *  - Demo (VITE_DEMO_AUTH=true): backend'in olmadığı statik yayın (GitHub Pages) içindir.
 *    Kullanıcılar bu tarayıcının localStorage'ında PBKDF2 özetli şifreyle tutulur.
 *    GERÇEK GÜVENLİK SAĞLAMAZ; yalnızca arayüzü denemek içindir.
 */
import {
  FIRMALAR,
  VARSAYILAN_FIRMA,
  epostaNormal,
  firmaBul,
  firmaKimlikMi,
  girisEpostasi,
  girisEslesir,
  kullaniciAdiGecerli,
  SIFRE_MIN_UZUNLUK,
  type Firma,
  type FirmaKimlik,
  type GirisYanit,
  type Kullanici,
  type KullaniciOlusturIstek,
  type Paginated,
  type SifreDegistirIstek,
} from '@muhasebe/shared';
import { api } from './api';
import { tokenOku } from './oturum';
import { BULUT_MODU, bulutHatasi, geciciIstemci, supabase } from './supabase';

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
  /** Bulut modunda: onay bekleyen hesabı onaylar (veri görebilir hale gelir). */
  kullaniciOnayla?(id: string): Promise<void>;
  /** Oturumdaki kullanıcının girebileceği firmalar (yönetici: hepsi). */
  erisilenFirmalar(k: Kullanici): Promise<Firma[]>;
  /** Yönetici: kullanıcının girebileceği firmaları belirler (listede olmayanlardan yetki kaldırılır). */
  firmaYetkisiKaydet?(id: string, firmalar: FirmaKimlik[], saltOkunur?: FirmaKimlik[]): Promise<void>;
}

const tumFirmalar = (): Firma[] => FIRMALAR.map((f) => ({ ...f }));

/** Kullanıcı rolündeki hesap için yetki listesinden firmalar (yönetici hepsine girer). */
function yetkiliFirmalar(k: Kullanici): Firma[] {
  if (k.rol === 'admin') return tumFirmalar();
  const izin = new Set<string>(k.firmalar ?? []);
  return tumFirmalar().filter((f) => izin.has(f.id));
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
  kullaniciEkle: (istek) =>
    api<Kullanici>('/auth/kullanicilar', { method: 'POST', body: JSON.stringify({ ...istek, eposta: girisEpostasi(istek.eposta) }) }),
  kullaniciSil: (id) => api<void>(`/auth/kullanicilar/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  // API sunucusunda firma yetkisi henüz yok: tüm kullanıcılar tüm firmaları görür (yalnızca geliştirme ortamı).
  erisilenFirmalar: async () => tumFirmalar(),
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
    eposta: girisEpostasi(i.eposta),
    adSoyad: i.adSoyad.trim(),
    rol: i.rol,
    firmalar: i.rol === 'admin' ? undefined : (i.firmalar ?? []).filter(firmaKimlikMi),
    saltOkunur: i.rol === 'admin' ? undefined : (i.saltOkunur ?? []).filter((f) => i.firmalar?.includes(f)),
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

/** Yeni kullanıcı girdisi: kullanıcı adı (ya da isteğe bağlı gerçek e-posta) ve şifre uzunluğu. */
function kullaniciGirdisiKontrol(istek: KullaniciOlusturIstek) {
  if (!istek.eposta.includes('@') && !kullaniciAdiGecerli(istek.eposta)) {
    throw hata('Kullanıcı adı 3-30 karakter olmalı; yalnızca harf, rakam, nokta, tire ve alt çizgi kullanılabilir.');
  }
  if (istek.sifre.length < SIFRE_MIN_UZUNLUK) throw hata(`Şifre en az ${SIFRE_MIN_UZUNLUK} karakter olmalı`);
}

/** Firma ayrımından önce açılmış demo kullanıcıları (yetki listesi yok) Merkez'e girer, önceden gördükleri veri oradadır. */
const disa = ({ tuz: _t, ozet: _o, ...k }: DemoKayit): Kullanici =>
  k.rol === 'admin' || k.firmalar ? k : { ...k, firmalar: [VARSAYILAN_FIRMA] };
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
    if (!k || (await ozetle(sifre, k.tuz)) !== k.ozet) throw hata('Kullanıcı adı veya şifre hatalı');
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
    kullaniciGirdisiKontrol(istek);
    const liste = await demoKullanicilar();
    if (liste.some((x) => x.eposta === girisEpostasi(istek.eposta))) {
      throw hata('Bu kullanıcı adıyla kayıtlı bir kullanıcı zaten var');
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
  erisilenFirmalar: async (k) => yetkiliFirmalar(k),
  async firmaYetkisiKaydet(id, firmalar, saltOkunur = []) {
    await adminGerekli();
    const liste = await demoKullanicilar();
    const f = firmalar.filter(firmaKimlikMi);
    yaz(K_KULLANICI, liste.map((x) => (x.id === id ? { ...x, firmalar: f, saltOkunur: saltOkunur.filter((y) => f.includes(y)) } : x)));
  },
};

/* ------------------------------------------------------------------ */
/* Bulut (Supabase Auth + `uyeler` tablosu)                            */
/* ------------------------------------------------------------------ */

interface UyeSatiri {
  user_id: string;
  eposta: string;
  ad_soyad: string;
  rol: 'admin' | 'kullanici';
  onayli: boolean;
  sifre_degistirilmeli: boolean;
  olusturma: string;
}

const uyeKullanici = (u: UyeSatiri): Kullanici => ({
  id: u.user_id,
  eposta: u.eposta,
  adSoyad: u.ad_soyad || u.eposta.split('@')[0]!,
  rol: u.rol,
  sifreDegistirilmeli: u.sifre_degistirilmeli,
  olusturma: u.olusturma,
  onayBekliyor: !u.onayli,
});

async function uyeGetir(id: string): Promise<UyeSatiri | null> {
  const { data, error } = await supabase().from('uyeler').select('*').eq('user_id', id).maybeSingle();
  if (error) throw bulutHatasi(error);
  return (data as UyeSatiri | null) ?? null;
}

/** Oturumdaki kullanıcının onaylı üye kaydı; onaysızsa oturum kapatılıp hata verilir. */
async function onayliUye(id: string): Promise<Kullanici> {
  const uye = await uyeGetir(id);
  if (!uye || !uye.onayli) {
    await supabase().auth.signOut().catch(() => undefined);
    throw new Error('Hesabınız yönetici onayı bekliyor. Yöneticiniz Kullanıcılar sayfasından onayladığında giriş yapabilirsiniz.');
  }
  const k = uyeKullanici(uye);
  if (k.rol === 'admin') return k;
  return { ...k, ...((await firmaYetkileri().catch(() => null))?.get(id) ?? { firmalar: [], saltOkunur: [] }) };
}

/** Firma yetkileri (RLS: yönetici hepsini, kullanıcı yalnızca kendisininkileri görür). */
async function firmaYetkileri(): Promise<Map<string, { firmalar: FirmaKimlik[]; saltOkunur: FirmaKimlik[] }>> {
  const { data, error } = await supabase().from('firma_yetkileri').select('user_id, firma_id, yazma');
  if (error) throw bulutHatasi(error, 'Firma yetkileri alınamadı (kurulum betiği güncel mi?)');
  const m = new Map<string, { firmalar: FirmaKimlik[]; saltOkunur: FirmaKimlik[] }>();
  for (const y of (data ?? []) as { user_id: string; firma_id: string; yazma?: boolean }[]) {
    if (!firmaKimlikMi(y.firma_id)) continue;
    const o = m.get(y.user_id) ?? { firmalar: [], saltOkunur: [] };
    o.firmalar.push(y.firma_id);
    if (y.yazma === false) o.saltOkunur.push(y.firma_id);
    m.set(y.user_id, o);
  }
  return m;
}

async function bulutYanit(): Promise<GirisYanit> {
  const { data } = await supabase().auth.getSession();
  const s = data.session;
  if (!s) throw new Error('Oturum açılamadı');
  const kullanici = await onayliUye(s.user.id);
  return { token: s.access_token, bitis: new Date((s.expires_at ?? 0) * 1000).toISOString(), kullanici };
}

const EPOSTA_DOGRULAMA_ACIK =
  'Supabase panelinde e-posta doğrulaması açık. Authentication → Sign In / Providers → Email bölümünde "Confirm email" seçeneğini kapatıp Save deyin, sonra kullanıcıyı yeniden ekleyin.';

const bulutArka: AuthArka = {
  demo: false,
  async giris(girdi, sifre) {
    const { error } = await supabase().auth.signInWithPassword({ email: girisEpostasi(girdi), password: sifre });
    if (error) {
      // Kullanıcı adından e-posta artık sunucuda aranmıyor (adres taramasına izin veriyordu): gerçek e-postayla
      // açılmış hesap e-postanın tamamını yazmalı.
      if (!girdi.includes('@') && /invalid login credentials/i.test(error.message)) {
        throw hata('Kullanıcı adı veya şifre hatalı. Hesabınız e-posta adresiyle açıldıysa e-postanın tamamını yazın.');
      }
      throw bulutHatasi(error, 'Giriş yapılamadı');
    }
    return bulutYanit();
  },
  async ben() {
    const { data, error } = await supabase().auth.getUser();
    if (error || !data.user) return null;
    try {
      return await onayliUye(data.user.id);
    } catch {
      return null;
    }
  },
  async cikis() {
    await supabase().auth.signOut().catch(() => undefined);
  },
  async sifreDegistir({ mevcutSifre, yeniSifre }) {
    const { data } = await supabase().auth.getUser();
    const eposta = data.user?.email;
    if (!eposta) throw hata('Oturum geçersiz');
    if (yeniSifre.length < SIFRE_MIN_UZUNLUK) throw hata(`Şifre en az ${SIFRE_MIN_UZUNLUK} karakter olmalı`);
    if (mevcutSifre === yeniSifre) throw hata('Yeni şifre mevcut şifreden farklı olmalı');
    const dogrula = await supabase().auth.signInWithPassword({ email: eposta, password: mevcutSifre });
    if (dogrula.error) throw hata('Mevcut şifre hatalı');
    const { error } = await supabase().auth.updateUser({ password: yeniSifre });
    if (error) throw bulutHatasi(error, 'Şifre değiştirilemedi');
    await supabase().rpc('sifre_degistirildi');
    return bulutYanit();
  },
  async kullanicilar() {
    const { data, error } = await supabase().from('uyeler').select('*').order('olusturma');
    if (error) throw bulutHatasi(error);
    const yetkiler = await firmaYetkileri();
    return (data as UyeSatiri[]).map((u) => ({ ...uyeKullanici(u), ...(yetkiler.get(u.user_id) ?? { firmalar: [], saltOkunur: [] }) }));
  },
  async kullaniciEkle(istek) {
    kullaniciGirdisiKontrol(istek);
    const eposta = girisEpostasi(istek.eposta);
    // Davetsiz kayıt veritabanında reddedilir: önce tek kullanımlık davet kodu oluşturulur (yalnızca yönetici).
    const davet = Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, '0')).join('');
    const { error: e0 } = await supabase().from('davetler').insert({ kod: davet });
    if (e0) throw bulutHatasi(e0, 'Davet oluşturulamadı (kurulum betiği güncel mi?)');
    // Ayrı istemciyle kayıt: yöneticinin kendi oturumu değişmez. Yeni hesap onaysız açılır, hemen onaylanır.
    const { data, error } = await geciciIstemci().auth.signUp({ email: eposta, password: istek.sifre, options: { data: { ad_soyad: istek.adSoyad.trim(), davet } } });
    if (error) throw bulutHatasi(error, 'Kullanıcı eklenemedi');
    const id = data.user?.id;
    // Aynı e-posta zaten varsa Supabase kimliksiz/boş kimlikli kullanıcı döndürür.
    if (!id || !data.user?.identities?.length) throw hata('Bu kullanıcı adıyla kayıtlı bir kullanıcı zaten var');
    // "Confirm email" açıksa hesap doğrulanmamış açılır ve giriş yapamaz; yöneticiyi uyar.
    if (!data.user?.email_confirmed_at) throw hata(EPOSTA_DOGRULAMA_ACIK);
    const { data: guncel, error: e2 } = await supabase()
      .from('uyeler')
      .update({ ad_soyad: istek.adSoyad.trim(), rol: istek.rol, onayli: true, sifre_degistirilmeli: true })
      .eq('user_id', id)
      .select()
      .maybeSingle();
    if (e2) throw bulutHatasi(e2, 'Kullanıcı açıldı ama onaylanamadı');
    if (!guncel) throw hata('Kullanıcı açıldı ama üye kaydı bulunamadı; Kullanıcılar listesinden onaylayın.');
    if (istek.rol !== 'admin' && istek.firmalar?.length) await bulutArka.firmaYetkisiKaydet!(id, istek.firmalar, istek.saltOkunur);
    return {
      ...uyeKullanici(guncel as UyeSatiri),
      firmalar: istek.rol === 'admin' ? undefined : istek.firmalar ?? [],
      saltOkunur: istek.rol === 'admin' ? undefined : istek.saltOkunur ?? [],
    };
  },
  async kullaniciSil(id) {
    const { data } = await supabase().auth.getUser();
    if (data.user?.id === id) throw hata('Kendi hesabınızı silemezsiniz');
    // Üyelik kaldırılır: hesap artık hiçbir veriyi göremez (giriş kaydı Supabase panelinden silinebilir).
    const { error } = await supabase().from('uyeler').delete().eq('user_id', id);
    if (error) throw bulutHatasi(error, 'Kullanıcı silinemedi');
  },
  async kullaniciOnayla(id) {
    const { error } = await supabase().from('uyeler').update({ onayli: true }).eq('user_id', id);
    if (error) throw bulutHatasi(error, 'Kullanıcı onaylanamadı');
  },
  async erisilenFirmalar() {
    // Liste veritabanından gelir: RLS yalnızca yetkili olunan firmaları döndürür (yönetici: hepsi).
    const { data, error } = await supabase().from('firmalar').select('id, ad, sira').order('sira');
    if (error) throw bulutHatasi(error, 'Firmalar alınamadı (kurulum betiği güncel mi?)');
    return ((data ?? []) as { id: string; ad: string }[]).flatMap((r) => {
      const f = firmaBul(r.id);
      return f ? [{ ...f, ad: r.ad || f.ad }] : [];
    });
  },
  async firmaYetkisiKaydet(id, firmalar, saltOkunur = []) {
    const secili = [...new Set(firmalar.filter(firmaKimlikMi))];
    let sil = supabase().from('firma_yetkileri').delete().eq('user_id', id);
    if (secili.length) sil = sil.not('firma_id', 'in', `(${secili.join(',')})`);
    const { error } = await sil;
    if (error) throw bulutHatasi(error, 'Firma yetkileri kaydedilemedi');
    if (!secili.length) return;
    const okur = new Set(saltOkunur);
    const { error: e2 } = await supabase()
      .from('firma_yetkileri')
      .upsert(secili.map((firma_id) => ({ user_id: id, firma_id, yazma: !okur.has(firma_id) })), { onConflict: 'user_id,firma_id' });
    if (e2) throw bulutHatasi(e2, 'Firma yetkileri kaydedilemedi');
  },

};

export const DEMO_MODU = !BULUT_MODU && import.meta.env.VITE_DEMO_AUTH === 'true';
export const authArka: AuthArka = BULUT_MODU ? bulutArka : DEMO_MODU ? demoArka : apiArka;
