/**
 * Bulut senkronu: çalışma yıllarının deposunu Supabase `donemler` tablosuyla eşler.
 *
 * Firma ayrımı: senkron tek bir firmanın satırlarıyla çalışır; her sorgu `firma_id` ile süzülür, yazışlar
 * `firma_id` taşır (sunucuda RLS da yalnızca yetkili firmanın satırlarına izin verir).
 *
 * Model (her yıl ayrı):
 *  - `taban`: sunucudaki son bilinen hal ({veri, revizyon}).
 *  - `bekleyen`: bu cihazda yapılmış ama sunucuya henüz yazılmamış değişiklikler (depo aksiyonları).
 *  - Ekranda görünen = taban + bekleyenler sırayla uygulanmış hal.
 * Yazış `revizyon` kontrolüyle yapılır; başka bir cihaz araya girdiyse sunucudaki güncel hal alınır, bekleyen
 * değişiklikler onun üzerine YENİDEN uygulanır ve tekrar yazılır. Böylece iki cihaz birbirinin kaydını ezmez.
 * Diğer cihazların değişiklikleri Realtime bildirimiyle (ve odak/bağlantı geri gelince kontrol) hemen gelir.
 *
 * Yazılamamış değişiklikler (internet yokken) tarayıcıda `muhasebe.bulut.bekleyen` anahtarında saklanır ve
 * sayfa yeniden açıldığında sunucu değişmemişse yazılır; değişmişse kaybolmasın diye ayrı bir yedeğe alınır.
 */
import type { RealtimeChannel } from '@supabase/supabase-js';
import { VARSAYILAN_FIRMA, type FirmaKimlik } from '@muhasebe/shared';
import type { State } from './cariStore';
import type { Donemler } from './donemler';
import { SURUM } from './kalicilik';
import { ac, sikistir } from '@/lib/sikistirma';
import { bulutHatasi, supabase } from '@/lib/supabase';

/** Bir yılın deposunu değiştiren işlem (yıl yoksa `s` undefined). `d` = o anki tüm yıllar (devir için). */
export type YilIslemi = (s: State | undefined, d: Donemler) => State;

/**
 * Sayfa yeniden açıldığında tarayıcıdan geri gelen, henüz yazılamamış değişiklikler: tek tek işlem değil,
 * yılın o anki TAM hali. Yalnızca dayandığı sunucu revizyonu (`tabanRev`) hâlâ geçerliyken uygulanabilir;
 * araya başka bir yazış girerse uygulanmaz (aksi halde eski hal buluta geri yazılır ve o arada yapılan
 * silme/ekleme gibi değişiklikler geri alınır).
 */
type AnlikGoruntu = YilIslemi & { tabanRev: number | null };
const anlikMi = (f: YilIslemi): f is AnlikGoruntu => 'tabanRev' in f;

/** Depo aksiyonundan doğan işlem: aksiyon (düz veri) saklanabilir ve yenilemeden sonra yeniden uygulanabilir. */
type AksiyonluIslem = YilIslemi & { aksiyon: unknown };
const aksiyonlu = (f: YilIslemi): f is AksiyonluIslem => 'aksiyon' in f;

/** Tarayıcıda saklanan bekleyen değişiklik: mümkünse aksiyon listesi (küçük, güncel verinin üzerine uygulanabilir), değilse tam görüntü. */
interface SakliBekleyen {
  taban: number | null;
  aksiyonlar?: unknown[];
  veri?: unknown;
}

interface Taban {
  veri: State;
  revizyon: number;
}

interface Satir {
  yil: number;
  veri: State;
  surum: number;
  revizyon: number;
}

export interface SenkronDurumu {
  asama: 'bekliyor' | 'yukleniyor' | 'hazir' | 'hata';
  /** Sunucuya yazılmayı bekleyen değişiklik var mı. */
  kaydediliyor: boolean;
  /** Son yazış ağ hatasıyla başarısız oldu; tekrar denenecek. */
  baglantiYok: boolean;
  /** Sunucudaki veri bu uygulamadan yeni bir sürümle yazılmış: sayfa yenilenmeli (yazma durdurulur). */
  yeniSurum: boolean;
  hata?: string;
  uyari?: string;
  /** Son başarısız yazışın sunucu mesajı (bağlantı dışı bir hata ise kullanıcıya gösterilir). */
  kayitHatasi?: string;
}

const BEKLEYEN_ANAHTAR = 'muhasebe.bulut.bekleyen';
/** Tarayıcıda tutulan en fazla yedek sayısı (eski olanlar silinir; her yedek yılın tamamı olabilir). */
const EN_FAZLA_YEDEK = 3;

/** Açık senkronlar (çıkışta bekleyen değişiklik var mı diye bakılır). */
const acikSenkronlar = new Set<BulutSenkron>();

/** Bu cihazda henüz buluta yazılmamış değişiklik var mı (çıkış yapmadan önce kullanıcı uyarılır). */
export function bulutBekleyenVar(): boolean {
  for (const s of acikSenkronlar) if (s.bekleyenVar) return true;
  return false;
}

/**
 * Çıkışta bu cihazdaki bulut kalıntıları silinir: bekleyen değişiklikler ve çakışma yedekleri yılın verisini
 * içerebilir; ortak kullanılan bilgisayarda bir sonraki kişi bunları okuyamamalı.
 */
export function bulutYerelTemizle() {
  try {
    const sil: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(BEKLEYEN_ANAHTAR)) sil.push(k);
    }
    sil.forEach((k) => localStorage.removeItem(k));
  } catch {
    /* depolama kapalı */
  }
}

/** Yedek yazar; aynı önekteki yedekler en fazla `EN_FAZLA_YEDEK` tane kalır (en eskiler silinir). */
function yedekYaz(onek: string, deger: string) {
  try {
    localStorage.setItem(`${onek}.yedek-${Date.now()}`, deger);
  } catch {
    /* yer yoksa yedek alınamaz */
  }
  try {
    const yedekler: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(`${onek}.yedek-`)) yedekler.push(k);
    }
    yedekler.sort((a, b) => Number(a.split('.yedek-')[1]) - Number(b.split('.yedek-')[1]));
    for (const k of yedekler.slice(0, Math.max(0, yedekler.length - EN_FAZLA_YEDEK))) localStorage.removeItem(k);
  } catch {
    /* depolama kapalı */
  }
}

/** Sunucu satırındaki veri sıkıştırılmışsa açılır (bkz. `lib/sikistirma.ts`; eski satırlar düz jsonb). */
async function satirAc(r: Satir): Promise<Satir> {
  return { ...r, veri: (await ac(r.veri)) as State };
}
/** Tek yazışın en uzun süresi (büyük yıllarda veri birkaç MB olabilir). */
const YAZMA_ZAMAN_ASIMI = 120_000;

export class BulutSenkron {
  private taban = new Map<string, Taban>();
  private bekleyen = new Map<string, YilIslemi[]>();
  private yerel: Donemler = { yillar: {} };
  private ucusta = new Set<string>();
  private kontrolGerekli = new Set<string>();
  private kanal: RealtimeChannel | null = null;
  private zamanlayici: ReturnType<typeof setTimeout> | null = null;
  private tekrarBekleme = 1000;
  private durdu = false;
  private temizlik: (() => void)[] = [];
  durum: SenkronDurumu = { asama: 'bekliyor', kaydediliyor: false, baglantiYok: false, yeniSurum: false };

  constructor(
    private firma: FirmaKimlik,
    private bos: State,
    private tamamla: (veri: unknown) => State,
    private bildir: (d: Donemler, durum: SenkronDurumu) => void,
    /** Saklanmış bir depo aksiyonunu yeniden işleme çevirir (aksiyonlar tekrar uygulanınca aynı sonucu vermeli). */
    private aksiyonIslemi: (aksiyon: unknown) => YilIslemi,
    /** Oturumdaki kullanıcı: bekleyen değişiklikler kullanıcıya özel saklanır (başka kullanıcının adıyla yazılmaz). */
    private kullaniciId: string,
    /**
     * Başka bir cihazın yazışından sonra yeniden uygulanan değişikliği denetler (ör. kasa eksiye düşüyor mu,
     * düzenlenen işlem bu arada silinmiş mi). Hata metni dönerse değişiklik uygulanmaz ve kullanıcı uyarılır.
     */
    private yenidenDogrula?: (once: State | undefined, sonra: State, aksiyon: unknown) => string | null,
  ) {
    acikSenkronlar.add(this);
  }

  /** Henüz buluta yazılmamış değişiklik var mı. */
  get bekleyenVar() {
    for (const l of this.bekleyen.values()) if (l.length) return true;
    return false;
  }

  /** Firmalardan ve kullanıcıya özel anahtarlardan önceki ortak anahtar (bir kez okunup taşınır). */
  private get eskiAnahtar() {
    return this.firma === VARSAYILAN_FIRMA ? BEKLEYEN_ANAHTAR : `${BEKLEYEN_ANAHTAR}.firma-${this.firma}`;
  }

  /** Bu firmanın bu kullanıcıya ait bekleyen değişiklik anahtarı. */
  private get bekleyenAnahtar() {
    return `${BEKLEYEN_ANAHTAR}.firma-${this.firma}.k-${this.kullaniciId}`;
  }

  /** Bu firmanın `donemler` satırları. */
  private tablo() {
    return supabase().from('donemler');
  }

  get donemler() {
    return this.yerel;
  }

  /** Sunucudan tüm yılları yükler, anlık bildirimleri açar. */
  async baslat() {
    this.durumGuncelle({ asama: 'yukleniyor', hata: undefined });
    try {
      const { data, error } = await this.tablo().select('yil, veri, surum, revizyon').eq('firma_id', this.firma);
      if (error) throw bulutHatasi(error, 'Veriler buluttan alınamadı');
      for (const r of (data ?? []) as Satir[]) this.satirAl(await satirAc(r), false);
      this.yerelHesapla();
      this.bekleyenleriGeriYukle();
      this.dinle();
      this.durumGuncelle({ asama: 'hazir' });
      this.kaydetPlanla(0);
    } catch (e) {
      this.durumGuncelle({ asama: 'hata', hata: e instanceof Error ? e.message : String(e) });
    }
  }

  durdur() {
    this.durdu = true;
    acikSenkronlar.delete(this);
    if (this.zamanlayici) clearTimeout(this.zamanlayici);
    if (this.kanal) void supabase().removeChannel(this.kanal);
    this.temizlik.forEach((f) => f());
  }

  /** Sunucuda hiç yıl var mı (ilk kurulumda aktarma sorusu için). */
  get bulutBos() {
    return this.taban.size === 0;
  }

  /** Bir yıla değişiklik uygular; ekran hemen güncellenir, sunucuya arkadan yazılır. */
  uygula(yil: number | string, islem: YilIslemi, aksiyon?: unknown) {
    if (this.durum.yeniSurum) throw new Error('Uygulamanın yeni sürümü yayınlandı. Değişiklik yapmadan önce sayfayı yenileyin.');
    const k = String(yil);
    const liste = this.bekleyen.get(k) ?? [];
    liste.push(aksiyon === undefined ? islem : Object.assign((s: State | undefined, d: Donemler) => islem(s, d), { aksiyon }));
    this.bekleyen.set(k, liste);
    this.yerel = { yillar: { ...this.yerel.yillar, [k]: islem(this.yerel.yillar[k], this.yerel) } };
    this.bekleyenleriSakla();
    this.bildir(this.yerel, this.durumGuncelle({ kaydediliyor: true }, false));
    // Art arda yapılan değişiklikler tek yazışta toplanır (her yazış yılın tamamını gönderir).
    this.kaydetPlanla(1000);
  }

  /* ---------------------------------------------------------------- iç işleyiş */

  private durumGuncelle(p: Partial<SenkronDurumu>, yay = true) {
    this.durum = { ...this.durum, ...p };
    if (yay) this.bildir(this.yerel, this.durum);
    return this.durum;
  }

  private satirAl(r: Satir, yay = true) {
    if (r.surum > SURUM) this.durumGuncelle({ yeniSurum: true }, false);
    const k = String(r.yil);
    const eski = this.taban.get(k);
    if (eski && eski.revizyon >= r.revizyon) return;
    this.taban.set(k, { veri: this.tamamla(r.veri), revizyon: r.revizyon });
    if (yay) this.yilHesapla(k);
  }

  /** Taban + bekleyenler → ekrandaki hal. */
  private yilHesapla(k: string) {
    this.eskiGoruntuleriAyikla(k);
    let s: State | undefined = this.taban.get(k)?.veri;
    const reddedilen: string[] = [];
    const liste = this.bekleyen.get(k) ?? [];
    for (const f of [...liste]) {
      const sonra = f(s, this.yerel);
      // Başka bir cihazın yazışından sonra yeniden uygulanan aksiyon, yerelde yapılan kontrolleri (eksi bakiye,
      // silinmiş işlemi düzenleme vb.) yeni verinin üzerinde yeniden geçmeli; geçmezse uygulanmaz.
      const hata = aksiyonlu(f) && this.yenidenDogrula ? this.yenidenDogrula(s, sonra, f.aksiyon) : null;
      if (hata) {
        reddedilen.push(hata);
        liste.splice(liste.indexOf(f), 1);
        continue;
      }
      s = sonra;
    }
    if (reddedilen.length) {
      this.durum = {
        ...this.durum,
        uyari: `${k} yılında bu cihazdaki ${reddedilen.length} değişiklik, o sırada başka bir yerden yapılan değişiklikle çeliştiği için kaydedilmedi: ${[...new Set(reddedilen)].join(' ')}`,
      };
      this.bekleyenleriSakla();
    }
    const yillar = { ...this.yerel.yillar };
    if (s) yillar[k] = s;
    else delete yillar[k];
    this.yerel = { yillar };
    this.bildir(this.yerel, this.durum);
  }

  /**
   * Taban değiştiyse (başka bir cihaz/sekme yazdıysa) tarayıcıdan geri gelmiş eski tam görüntü artık uygulanmaz:
   * tarayıcıda yedeklenir ve kullanıcı uyarılır. Normal işlemler (reducer adımları) yeni tabanın üzerine uygulanır.
   */
  private eskiGoruntuleriAyikla(k: string) {
    const liste = this.bekleyen.get(k);
    if (!liste?.length) return;
    const rev = this.taban.get(k)?.revizyon ?? null;
    const eski = liste.filter((f) => anlikMi(f) && f.tabanRev !== rev);
    if (!eski.length) return;
    this.bekleyen.set(k, liste.filter((f) => !eski.includes(f)));
    try {
      const veri = eski[eski.length - 1]!(undefined, this.yerel);
      yedekYaz(this.bekleyenAnahtar, JSON.stringify({ [k]: { taban: (eski[0] as AnlikGoruntu).tabanRev, veri } }));
    } catch {
      /* yer yoksa yedek alınamaz */
    }
    this.durum = {
      ...this.durum,
      uyari: `${k} yılında bu cihazda daha önce kaydedilemeden kalmış değişiklikler vardı; o sırada veri başka bir yerden değiştirildiği için buluta yazılmadı (tarayıcıda yedeklendi).`,
    };
  }

  private yerelHesapla() {
    const yillar: Record<string, State> = {};
    for (const [k, t] of this.taban) yillar[k] = t.veri;
    this.yerel = { yillar };
    for (const k of this.bekleyen.keys()) this.yilHesapla(k);
  }

  private dinle() {
    this.kanal = supabase()
      .channel(`donemler-${this.firma}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'donemler', filter: `firma_id=eq.${this.firma}` }, (p) => {
        const yeni = p.new as (Partial<Satir> & { firma_id?: string }) | undefined;
        if (yeni?.yil == null || (yeni.firma_id && yeni.firma_id !== this.firma)) return;
        const k = String(yeni.yil);
        if ((this.taban.get(k)?.revizyon ?? 0) >= (yeni.revizyon ?? 0)) return; // kendi yazışımız ya da eski
        if (this.ucusta.has(k)) this.kontrolGerekli.add(k);
        else void this.yilGetir(k);
      })
      .subscribe();
    // Bildirim kaçarsa (uyku, bağlantı kopması): odaklanınca ve bağlantı gelince revizyonları kontrol et.
    const kontrol = () => {
      if (document.visibilityState === 'visible') void this.revizyonKontrol();
    };
    const cevrimici = () => {
      this.tekrarBekleme = 1000;
      void this.revizyonKontrol();
      this.kaydetPlanla(0);
    };
    document.addEventListener('visibilitychange', kontrol);
    window.addEventListener('online', cevrimici);
    const aralik = setInterval(kontrol, 60_000);
    this.temizlik.push(
      () => document.removeEventListener('visibilitychange', kontrol),
      () => window.removeEventListener('online', cevrimici),
      () => clearInterval(aralik),
    );
  }

  private async revizyonKontrol() {
    const { data, error } = await this.tablo().select('yil, revizyon, surum').eq('firma_id', this.firma);
    if (error || !data) return;
    for (const r of data as Pick<Satir, 'yil' | 'revizyon' | 'surum'>[]) {
      if (r.surum > SURUM) this.durumGuncelle({ yeniSurum: true });
      const k = String(r.yil);
      if ((this.taban.get(k)?.revizyon ?? 0) >= r.revizyon) continue;
      if (this.ucusta.has(k)) this.kontrolGerekli.add(k);
      else await this.yilGetir(k);
    }
  }

  private async yilGetir(k: string) {
    const { data, error } = await this.tablo().select('yil, veri, surum, revizyon').eq('firma_id', this.firma).eq('yil', Number(k)).maybeSingle();
    if (error || !data) return;
    this.satirAl(await satirAc(data as Satir));
  }

  private kaydetPlanla(ms: number) {
    if (this.durdu || this.durum.asama !== 'hazir') return;
    if (this.zamanlayici) clearTimeout(this.zamanlayici);
    this.zamanlayici = setTimeout(() => void this.kaydet(), ms);
  }

  private async kaydet() {
    this.zamanlayici = null;
    const yillar = [...this.bekleyen.entries()].filter(([k, l]) => l.length && !this.ucusta.has(k)).map(([k]) => k);
    if (!yillar.length) return this.bittiMi();
    if (this.durum.yeniSurum) return;
    let agHatasi = false;
    let mesaj: string | undefined;
    await Promise.all(
      yillar.map(async (k) => {
        try {
          await this.yilKaydet(k);
        } catch (e) {
          agHatasi = true;
          mesaj = (e as { message?: string } | null)?.message || String(e);
          console.error('Bulut kaydı başarısız; tekrar denenecek', e);
        }
      }),
    );
    if (agHatasi) {
      this.durumGuncelle({ baglantiYok: true, kayitHatasi: mesaj });
      this.kaydetPlanla(this.tekrarBekleme);
      this.tekrarBekleme = Math.min(this.tekrarBekleme * 2, 30_000);
      return;
    }
    this.tekrarBekleme = 1000;
    if (this.durum.baglantiYok) this.durumGuncelle({ baglantiYok: false, kayitHatasi: undefined });
    if ([...this.bekleyen.values()].some((l) => l.length)) this.kaydetPlanla(0);
    else this.bittiMi();
  }

  private bittiMi() {
    if ([...this.bekleyen.values()].every((l) => !l.length) && !this.ucusta.size) {
      this.bekleyenleriSakla();
      if (this.durum.kaydediliyor) this.durumGuncelle({ kaydediliyor: false });
    }
  }

  /** Bir yılı yazar; çakışmada sunucu halini alıp bekleyenleri yeniden uygular ve tekrar dener. */
  private async yilKaydet(k: string) {
    this.ucusta.add(k);
    try {
      for (let deneme = 0; deneme < 5; deneme++) {
        const liste = this.bekleyen.get(k) ?? [];
        const n = liste.length;
        if (!n) return;
        const gonderilen = liste.slice();
        const veri = this.yerel.yillar[k];
        if (!veri) return;
        const taban = this.taban.get(k);
        const yeniRev = (taban?.revizyon ?? 0) + 1;
        // Sunucuya sıkıştırılmış yazılır (büyük yıllar düz jsonb olarak zaman aşımına uğruyor).
        const sikistirilmis = await sikistir(veri);
        let basarili: boolean;
        // Askıda kalan istek kaydı sonsuza kadar bekletmesin: süre dolunca iptal edilip yeniden denenir
        // (yazış sunucuda tamamlanmışsa tekrar deneme çakışma olarak görülür ve aksiyonlar güncel verinin üzerine uygulanır).
        const iptal = new AbortController();
        const sure = setTimeout(() => iptal.abort(), YAZMA_ZAMAN_ASIMI);
        try {
          if (taban) {
            const { data, error } = await this.tablo()
              .update({ veri: sikistirilmis, surum: SURUM, revizyon: yeniRev })
              .eq('firma_id', this.firma)
              .eq('yil', Number(k))
              .eq('revizyon', taban.revizyon)
              .select('yil')
              .abortSignal(iptal.signal);
            if (error) throw error;
            basarili = (data?.length ?? 0) > 0;
          } else {
            const { error } = await this.tablo().insert({ firma_id: this.firma, yil: Number(k), veri: sikistirilmis, surum: SURUM, revizyon: yeniRev }).abortSignal(iptal.signal);
            if (error && error.code !== '23505') throw error;
            basarili = !error;
          }
        } finally {
          clearTimeout(sure);
        }
        if (basarili) {
          this.taban.set(k, { veri, revizyon: yeniRev });
          // Yazılanlar listeden çıkarılır (o arada eklenenler kalır; sıra kayması olmasın diye kimlikle).
          const yazilan = new Set(gonderilen);
          this.bekleyen.set(k, (this.bekleyen.get(k) ?? []).filter((f) => !yazilan.has(f)));
          // Yazış sürerken eklenen değişiklikler zaten ekranda; yeni taban üzerinde aynı sonucu verir.
          this.bekleyenleriSakla();
          if (this.kontrolGerekli.delete(k)) await this.yilGetir(k);
          return;
        }
        // Çakışma: başka bir cihaz bu yılı değiştirmiş. Güncel hali al, değişikliklerimizi üzerine uygula.
        this.kontrolGerekli.delete(k);
        const { data, error } = await this.tablo().select('yil, veri, surum, revizyon').eq('firma_id', this.firma).eq('yil', Number(k)).maybeSingle();
        if (error) throw error;
        if (data) this.satirAl(await satirAc(data as Satir));
        if (this.durum.yeniSurum) return;
      }
      throw new Error('Kayıt çok kez çakıştı');
    } finally {
      this.ucusta.delete(k);
    }
  }

  /* ---------------------------------------------------------------- yazılamamış değişikliklerin yedeği */

  private bekleyenleriSakla() {
    try {
      const kayit: Record<string, SakliBekleyen> = {};
      for (const [k, l] of this.bekleyen) {
        if (!l.length) continue;
        const taban = this.taban.get(k)?.revizyon ?? null;
        // Tümü aksiyonsa yalnızca aksiyonlar saklanır: küçük kalır ve yenilemeden sonra başka bir cihazın
        // yazışı araya girse de güncel verinin üzerine yeniden uygulanabilir (silme/ekleme kaybolmaz).
        if (l.every(aksiyonlu)) kayit[k] = { taban, aksiyonlar: l.map((f) => f.aksiyon) };
        else if (this.yerel.yillar[k]) kayit[k] = { taban, veri: this.yerel.yillar[k] };
      }
      if (Object.keys(kayit).length) localStorage.setItem(this.bekleyenAnahtar, JSON.stringify(kayit));
      else localStorage.removeItem(this.bekleyenAnahtar);
    } catch {
      // Depolama dolu/kapalı: değişiklik yalnızca bellekte; sayfa kapanırsa kaybolur. Kullanıcı bilmeli.
      this.durum = {
        ...this.durum,
        uyari: 'Kaydedilmeyi bekleyen değişiklikler tarayıcıya yedeklenemedi (depolama dolu). Buluta yazılana kadar sayfayı kapatmayın ya da yenilemeyin.',
      };
    }
  }

  private bekleyenleriGeriYukle() {
    let ham: string | null = null;
    try {
      ham = localStorage.getItem(this.bekleyenAnahtar);
      // Önceki sürümün ortak anahtarı: bir kez bu kullanıcıya taşınır ve silinir.
      const eski = localStorage.getItem(this.eskiAnahtar);
      if (eski) {
        localStorage.removeItem(this.eskiAnahtar);
        if (!ham) ham = eski;
      }
    } catch {
      return;
    }
    if (!ham) return;
    try {
      const kayit = JSON.parse(ham) as Record<string, SakliBekleyen>;
      const cakisan: string[] = [];
      for (const [k, b] of Object.entries(kayit)) {
        const taban = this.taban.get(k)?.revizyon ?? null;
        if (Array.isArray(b.aksiyonlar) && this.taban.has(k)) {
          // Aksiyonlar güncel sunucu verisinin üzerine yeniden uygulanır (tekrar uygulanmaları zararsızdır).
          const islemler = b.aksiyonlar.map((a) => Object.assign(this.aksiyonIslemi(a), { aksiyon: a }));
          this.bekleyen.set(k, [...(this.bekleyen.get(k) ?? []), ...islemler]);
          this.yilHesapla(k);
        } else if (taban === b.taban && b.veri) {
          const veri = this.tamamla(b.veri);
          const goruntu: AnlikGoruntu = Object.assign(() => veri, { tabanRev: taban });
          this.bekleyen.set(k, [...(this.bekleyen.get(k) ?? []), goruntu]);
          this.yilHesapla(k);
        } else cakisan.push(k);
      }
      if (cakisan.length) {
        yedekYaz(this.bekleyenAnahtar, ham);
        this.durumGuncelle({
          uyari: `${cakisan.join(', ')} yılında bu cihazda kaydedilemeden kalmış değişiklikler vardı; o sırada başka bir cihaz veriyi değiştirdiği için otomatik eklenmedi (tarayıcıda yedeklendi).`,
        });
      }
      this.bekleyenleriSakla();
    } catch {
      /* bozuk kayıt: dokunma */
    }
  }

  /** Boş başlangıç yılı (bulutta hiç veri yokken). */
  bosYil(yil: number) {
    this.uygula(yil, (s) => s ?? this.bos);
  }
}
