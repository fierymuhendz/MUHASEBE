/**
 * Bulut senkronu: çalışma yıllarının deposunu Supabase kayıt tablolarıyla eşler (her kayıt ayrı satır,
 * bkz. `satirlar.ts` ve `supabase/kurulum.sql`). Yazışlar yalnızca değişen kayıtları `donem_yaz` fonksiyonuna
 * gönderir; sunucu yetkiyi, revizyonu ve muhasebe kurallarını (tutar, tarih, kasa/banka eksi bakiye) denetler.
 * Eski düzende (yıl başına tek blok, `donemler`) kalmış firmanın verisi ilk açılışta tablolara taşınır.
 *
 * Firma ayrımı: senkron tek bir firmanın satırlarıyla çalışır; her sorgu `firma_id` ile süzülür, yazışlar
 * `firma_id` taşır (sunucuda RLS da yalnızca yetkili firmanın satırlarına izin verir).
 *
 * Model (her yıl ayrı):
 *  - `taban`: sunucudaki son bilinen hal ({veri, revizyon, sıralar}).
 *  - `bekleyen`: bu cihazda yapılmış ama sunucuya henüz yazılmamış değişiklikler (depo aksiyonları).
 *  - Ekranda görünen = taban + bekleyenler sırayla uygulanmış hal.
 * Yazış `revizyon` kontrolüyle yapılır; başka bir cihaz araya girdiyse yalnızca değişen satırlar alınır, bekleyen
 * değişiklikler güncel halin üzerine YENİDEN uygulanır ve tekrar yazılır. Böylece iki cihaz birbirinin kaydını ezmez.
 * Sunucu bir değişikliği kural gereği reddederse (ör. kasa eksiye düşüyor) o değişiklik atılır, kullanıcı uyarılır.
 * Diğer cihazların değişiklikleri Realtime bildirimiyle (ve odak/bağlantı geri gelince kontrol) hemen gelir.
 *
 * Yazılamamış değişiklikler (internet yokken) tarayıcıda `muhasebe.bulut.bekleyen` anahtarında saklanır ve
 * sayfa yeniden açıldığında sunucu değişmemişse yazılır; değişmişse kaybolmasın diye ayrı bir yedeğe alınır.
 */
import type { RealtimeChannel } from '@supabase/supabase-js';
import { VARSAYILAN_FIRMA, type FirmaKimlik } from '@muhasebe/shared';
import type { State } from './cariStore';
import type { Donemler } from './donemler';
import { ac } from '@/lib/sikistirma';
import { bulutHatasi, supabase } from '@/lib/supabase';
import { onbellekOku, onbellekTemizle, onbellekYaz } from '@/lib/bulutOnbellek';
import { durumdanSatirlar, farkHesapla, parcala, satirlariUygula, degisikliktenSatir, type Degisiklik, type Siralar, type SunucuSatiri, type Tablo } from './satirlar';

/**
 * Buluttaki veri düzeninin sürümü: 6 = kayıt tabloları. Sunucudaki yıl daha yeni bir sürümle yazılmışsa bu
 * uygulama yazmayı durdurur ve sayfanın yenilenmesini ister (eski sürümler 6'yı görünce aynısını yapar).
 */
export const BULUT_SURUM = 6;
/** Tek yazıştaki en fazla kayıt (büyük yazışlar parçalanır). */
const PARCA_BOYUTU = 1000;
/** Zaman aşımında parça bu boyuta kadar küçültülür. */
const EN_KUCUK_PARCA = 50;

/** Sunucu ifadesi zaman aşımına uğradı mı (PostgreSQL 57014; işlem geri alınmıştır, aynı revizyonla tekrar denenebilir). */
function zamanAsimiMi(e: unknown): boolean {
  const h = e as { code?: string; message?: string } | null;
  return h?.code === '57014' || /statement timeout/i.test(h?.message ?? '');
}
/**
 * Satır okumada sayfa boyutu (`donem_oku` tek çağrıda en fazla bu kadar satır döner). Sunucu bir sayfayı zaman
 * aşımıyla keserse (küçük sunucuda soğuk önbellek, büyük faturalar) aynı yer yarı boyutla yeniden istenir.
 */
const OKUMA_SAYFASI = 2000;
const EN_KUCUK_OKUMA = 100;
/** Önbelleğe yazmadan önce beklenen süre (art arda değişiklikler tek yazışta toplanır). */
const ONBELLEK_GECIKME = 5000;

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

/**
 * Tarayıcıda saklanan bekleyen değişiklik: mümkünse aksiyon listesi (küçük, güncel verinin üzerine uygulanabilir),
 * değilse tam görüntü. `duzen: 'satir'` kayıt tablolarına geçişten sonra yazılmış görüntüdür (öncekinin revizyon
 * numaraları yeni düzende anlamsızdır; uygulanmaz, yedeklenir).
 */
interface SakliBekleyen {
  taban: number | null;
  duzen?: 'satir';
  aksiyonlar?: unknown[];
  veri?: unknown;
}

interface Taban {
  veri: State;
  revizyon: number;
  siralar: Siralar;
}

/** `donem_durumu` satırı: yılın revizyonu ve sürümü. */
interface Durum {
  yil: number;
  revizyon: number;
  surum: number;
}

/** Eski blok satırı (`donemler`; yalnızca taşımada okunur). */
interface BlokSatiri {
  yil: number;
  veri: unknown;
}

/** Sunucunun hata kodu (`donem_yaz`: MU403 yetki, MU409 çakışma, MU422 kural, MU426 sürüm, MU428 taşıma). */
function hataKodu(e: unknown): string | undefined {
  return (e as { code?: string } | null)?.code;
}
const KURAL_HATASI = new Set(['MU403', 'MU422']);

/**
 * Bir yılın satırlarını `donem_oku` ile okur (`sonra` revizyonundan yeni olanlar; 0 ise yalnızca yaşayan
 * kayıtlar). Büyük yıl birkaç sayfada gelir (sayfa başına en fazla `OKUMA_SAYFASI` satır). Dönen revizyon ilk
 * sayfanınkidir; sonraki sayfalarda araya giren yazışların satırları da gelebilir, bir sonraki artımlı okuma
 * aynı revizyondan başladığı için eksik kalmaz.
 */
async function satirlariOku(firma: FirmaKimlik, yil: number, sonra: number): Promise<{ satirlar: SunucuSatiri[]; revizyon: number; surum: number }> {
  const satirlar: SunucuSatiri[] = [];
  let imlec: [string, string] | null = null;
  let ilk: { revizyon: number; surum: number } | null = null;
  let sinir = OKUMA_SAYFASI;
  do {
    const { data, error } = await supabase().rpc('donem_oku', {
      f: firma,
      y: yil,
      sonra,
      imlec_tablo: imlec?.[0] ?? null,
      imlec_id: imlec?.[1] ?? null,
      sinir,
    });
    if (error && zamanAsimiMi(error) && sinir > EN_KUCUK_OKUMA) {
      sinir = Math.max(EN_KUCUK_OKUMA, Math.floor(sinir / 2));
      continue;
    }
    if (error) throw bulutHatasi(error, 'Veriler buluttan alınamadı');
    const yanit = data as { revizyon: number; surum: number; satirlar: [Tablo, string, unknown, number, boolean][]; devam: [string, string] | null };
    ilk ??= { revizyon: Number(yanit.revizyon), surum: Number(yanit.surum) };
    for (const [t, id, veri, sira, silindi] of yanit.satirlar) satirlar.push({ t, id, veri, sira, silindi });
    imlec = yanit.devam;
  } while (imlec);
  return { satirlar, ...ilk! };
}

/** Uygulanan aksiyonların türleri (sunucu günlüğüne ve yönetici işlemi denetimine). */
function etiket(liste: YilIslemi[]): string {
  const turler = new Set<string>();
  for (const f of liste) {
    const tur = aksiyonlu(f) ? (f.aksiyon as { type?: unknown } | null)?.type : undefined;
    turler.add(typeof tur === 'string' ? tur : 'islem');
  }
  return [...turler].join(',');
}

const bekle = (ms: number) => new Promise((r) => setTimeout(r, ms));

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
  /** Yükleme ekranında gösterilecek ilerleme (ör. veri taşıması). */
  bilgi?: string;
  /** Son başarısız yazışın sunucu mesajı (bağlantı dışı bir hata ise kullanıcıya gösterilir). */
  kayitHatasi?: string;
  /** Firmanın bilinen çalışma yılları (sunucudakiler + bu cihazda yeni açılanlar), küçükten büyüğe. */
  yillar: number[];
  /** Verisi bu cihaza yüklenmiş yıllar (yıllar ihtiyaç oldukça, ayrı ayrı yüklenir). */
  yuklenen: number[];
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
  onbellekTemizle();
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

/** Tek yazışın en uzun süresi. */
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
  /** Taşımanın bitiş zamanı: önbellek anahtarına girer (yeniden taşınan verinin eski önbelleği kullanılmaz). */
  private nesil = '';
  private onbellekZamanlayicilari = new Map<string, ReturnType<typeof setTimeout>>();
  /** Sunucu kural hatası veren yıllar: bekleyenler tek tek gönderilir (yalnızca hatalı olan atılsın). */
  private tekTek = new Set<string>();
  private durdu = false;
  private temizlik: (() => void)[] = [];
  /**
   * Sunucudaki yıllar (`donem_durumu`, yalnızca yıl/revizyon: küçük). Yılların SATIRLARI açılışta indirilmez;
   * yalnızca istenen yıl (`yilIste`: seçili yıl, devir için komşu yıl, bekleyen değişikliği olan yıl) yüklenir.
   */
  private sunucu = new Map<string, Durum>();
  /** `donem_durumu` okundu mu (öncesinde gelen yıl istekleri `istenen`de bekler). */
  private sunucuOkundu = false;
  private istenen = new Set<string>();
  /** Satırları yüklenmiş yıllar. */
  private yuklenen = new Set<string>();
  private yuklemeler = new Map<string, Promise<void>>();
  /** Açılış (yıl listesi + ilk yıllar) bitince çözülür; açılış hata verirse reddedilir. */
  private acilisBitti!: (hata?: unknown) => void;
  private acilis = new Promise<void>((coz, red) => {
    this.acilisBitti = (hata) => (hata === undefined ? coz() : red(hata));
  });
  durum: SenkronDurumu = { asama: 'bekliyor', kaydediliyor: false, baglantiYok: false, yeniSurum: false, yillar: [], yuklenen: [] };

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

  get donemler() {
    return this.yerel;
  }

  /**
   * Firmanın yıl listesini alır ve yalnızca gereken yılları yükler: önceden seçilmiş yıl (`yilIste`) ve bu
   * cihazda kaydedilemeden kalmış değişikliği olan yıllar. Diğer yıllar seçilince (`yilIste`) yüklenir.
   */
  async baslat() {
    this.durumGuncelle({ asama: 'yukleniyor', hata: undefined });
    try {
      await this.tasimaGerekirse();
      const { data, error } = await supabase().from('donem_durumu').select('yil, revizyon, surum').eq('firma_id', this.firma);
      if (error) throw bulutHatasi(error, 'Veriler buluttan alınamadı');
      for (const d of (data ?? []) as Durum[]) {
        this.sunucu.set(String(d.yil), d);
        if (d.surum > BULUT_SURUM) this.durum = { ...this.durum, yeniSurum: true };
      }
      this.sunucuOkundu = true;
      // Kaydedilemeden kalmış değişiklikler yılın güncel verisinin üzerine uygulanır: o yıllar da yüklenmeli.
      // Yıllar sırayla okunur (aynı anda birkaç büyük okuma küçük sunucuyu zaman aşımına sokuyordu).
      for (const k of new Set([...this.istenen, ...this.sakliBekleyenYillari()])) await this.yilYukle(k, false);
      this.durum = { ...this.durum, bilgi: undefined };
      this.yerelHesapla();
      this.bekleyenleriGeriYukle();
      this.dinle();
      this.durumGuncelle({ asama: 'hazir' });
      this.acilisBitti();
      this.kaydetPlanla(0);
    } catch (e) {
      const hata = e instanceof Error ? e.message : String(e);
      this.durumGuncelle({ asama: 'hata', hata });
      this.acilis.catch(() => undefined); // bekleyen yoksa işlenmemiş ret uyarısı vermesin
      this.acilisBitti(new Error(hata));
    }
  }

  /**
   * Yılın verisini yükler (yüklüyse hemen döner). Sunucuda olmayan yıl için bir şey indirilmez. Açılış henüz
   * yıl listesini okumadıysa istek sıraya alınır ve açılışta yüklenir.
   */
  yilIste(yil: number | string): Promise<void> {
    const k = String(yil);
    if (this.yuklenen.has(k)) return Promise.resolve();
    if (this.durum.asama !== 'hazir') {
      // Açılış sürüyor: yıl açılışta yüklenir (sonra yine de yüklü değilse burada yüklenir).
      this.istenen.add(k);
      return this.acilis.then(() => this.yilIste(k));
    }
    return this.yilYukle(k, true);
  }

  /** Yılın verisi bu cihazda hazır mı (sunucuda olmayan yıl da "hazır" sayılır: yeni açılır). */
  yilYuklu(yil: number | string): boolean {
    const k = String(yil);
    return this.yuklenen.has(k) || (this.sunucuOkundu && !this.sunucu.has(k));
  }

  /** Bir yılı bir kez yükler (aynı anda gelen istekler aynı yüklemeyi bekler). */
  private yilYukle(k: string, yay: boolean): Promise<void> {
    if (this.yuklenen.has(k)) return Promise.resolve();
    const suren = this.yuklemeler.get(k);
    if (suren) return suren;
    const p = (async () => {
      const d = this.sunucu.get(k);
      if (d) {
        // Önce bu tarayıcının önbelleğinden kurulur; sunucudan yalnızca sonrasında değişen satırlar istenir.
        const o = await onbellekOku(this.onbellekAnahtari(k));
        if (o && o.revizyon <= d.revizyon && !this.taban.has(k)) this.taban.set(k, { veri: o.veri, revizyon: o.revizyon, siralar: o.siralar });
        await this.yilGetir(k, d, false, true);
      }
      if (this.durdu) return;
      this.yuklenen.add(k);
      if (yay) {
        this.yilHesapla(k);
        if (this.bekleyen.get(k)?.length) this.kaydetPlanla(0);
      }
    })().finally(() => this.yuklemeler.delete(k));
    this.yuklemeler.set(k, p);
    return p;
  }

  /** Bekleyen değişikliği olan yüklenmemiş yılı arkada yükler; olmazsa kayıt döngüsü yeniden dener. */
  private arkadaYukle(k: string) {
    if (this.yuklemeler.has(k)) return;
    void this.yilYukle(k, true).catch((e) => {
      this.durumGuncelle({ baglantiYok: true, kayitHatasi: e instanceof Error ? e.message : String(e) });
      this.kaydetPlanla(this.tekrarBekleme);
    });
  }

  /** Yılın satırları buraya yüklü değil ama sunucuda var: değişiklik ancak yüklenince hesaplanıp yazılabilir. */
  private yuklenmedi(k: string) {
    return !this.yuklenen.has(k) && this.sunucu.has(k);
  }

  /** Tarayıcıda kaydedilemeden kalmış değişikliği olan yıllar. */
  private sakliBekleyenYillari(): string[] {
    try {
      const ham = localStorage.getItem(this.bekleyenAnahtar) ?? localStorage.getItem(this.eskiAnahtar);
      return ham ? Object.keys(JSON.parse(ham) as Record<string, unknown>) : [];
    } catch {
      return [];
    }
  }

  /** Kullanıcı "Şimdi eşitle" dedi: diğer cihazların değişikliklerini al, bekleyenleri hemen gönder. */
  async simdiEsitle(): Promise<void> {
    if (!navigator.onLine) throw new Error('İnternet bağlantısı yok; bağlantı gelince kendiliğinden eşitlenir.');
    this.tekrarBekleme = 1000;
    this.kaydetPlanla(0);
    if (!(await this.revizyonKontrol())) throw new Error('Sunucuya ulaşılamadı; biraz sonra yeniden deneyin.');
  }

  durdur() {
    this.durdu = true;
    acikSenkronlar.delete(this);
    if (this.zamanlayici) clearTimeout(this.zamanlayici);
    this.onbellekZamanlayicilari.forEach((t) => clearTimeout(t));
    if (this.kanal) void supabase().removeChannel(this.kanal);
    this.temizlik.forEach((f) => f());
  }

  /** Sunucuda hiç yıl var mı (ilk kurulumda aktarma sorusu için). */
  get bulutBos() {
    return this.sunucu.size === 0 && this.taban.size === 0;
  }

  /** Bir yıla değişiklik uygular; ekran hemen güncellenir, sunucuya arkadan yazılır. */
  uygula(yil: number | string, islem: YilIslemi, aksiyon?: unknown) {
    if (this.durum.yeniSurum) throw new Error('Uygulamanın yeni sürümü yayınlandı. Değişiklik yapmadan önce sayfayı yenileyin.');
    if (!this.sunucuOkundu) throw new Error('Bulut bağlantısı hazır değil.');
    const k = String(yil);
    const yuklenmedi = this.yuklenmedi(k);
    // Yüklenmemiş yıla yalnızca depo aksiyonu sıraya alınabilir (yıl yüklenince güncel verinin üzerine uygulanır);
    // tam görüntü/hesaplanmış işlem eksik veriyle hesaplanıp sunucudaki yılın üzerine yazılmamalı.
    if (yuklenmedi && aksiyon === undefined) throw new Error(`${k} yılının verileri henüz yüklenmedi; biraz sonra tekrar deneyin.`);
    const liste = this.bekleyen.get(k) ?? [];
    liste.push(aksiyon === undefined ? islem : Object.assign((s: State | undefined, d: Donemler) => islem(s, d), { aksiyon }));
    this.bekleyen.set(k, liste);
    if (yuklenmedi) {
      this.bekleyenleriSakla();
      this.durumGuncelle({ kaydediliyor: true });
      this.arkadaYukle(k);
      return;
    }
    if (!this.sunucu.has(k)) this.yuklenen.add(k);
    this.yerel = { yillar: { ...this.yerel.yillar, [k]: islem(this.yerel.yillar[k], this.yerel) } };
    this.bekleyenleriSakla();
    this.durumGuncelle({ kaydediliyor: true });
    // Art arda yapılan değişiklikler tek yazışta toplanır.
    this.kaydetPlanla(1000);
  }

  /* ---------------------------------------------------------------- iç işleyiş */

  private durumGuncelle(p: Partial<SenkronDurumu>, yay = true) {
    this.durum = { ...this.durum, ...p };
    if (yay) this.yayinla();
    return this.durum;
  }

  /** Ekrana son hali bildirir (yıl listesi ve yüklenen yıllar durumla birlikte gider). */
  private yayinla() {
    const sirala = (l: Iterable<string>) => [...new Set(l)].map(Number).sort((a, b) => a - b);
    this.durum = {
      ...this.durum,
      yillar: sirala([...this.sunucu.keys(), ...Object.keys(this.yerel.yillar)]),
      yuklenen: sirala([...this.yuklenen].filter((k) => this.yerel.yillar[k] || this.sunucu.has(k))),
    };
    this.bildir(this.yerel, this.durum);
  }


  /** Taban + bekleyenler → ekrandaki hal. */
  private yilHesapla(k: string) {
    if (this.yuklenmedi(k)) return;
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
    this.yayinla();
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
      .channel(`donem-durumu-${this.firma}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'donem_durumu', filter: `firma_id=eq.${this.firma}` }, (p) => {
        const yeni = p.new as (Partial<Durum> & { firma_id?: string }) | undefined;
        if (yeni?.yil == null || (yeni.firma_id && yeni.firma_id !== this.firma)) return;
        if ((yeni.surum ?? 0) > BULUT_SURUM) this.durumGuncelle({ yeniSurum: true });
        const k = String(yeni.yil);
        if (!this.sunucu.has(k)) {
          this.sunucu.set(k, { yil: yeni.yil, revizyon: yeni.revizyon ?? 0, surum: yeni.surum ?? 0 });
          this.yayinla();
        }
        if ((this.taban.get(k)?.revizyon ?? 0) >= (yeni.revizyon ?? 0)) return; // kendi yazışımız ya da eski
        if (!this.yuklenen.has(k)) return; // bu cihazda açılmamış yıl: açılınca güncel hali okunur
        if (this.ucusta.has(k)) this.kontrolGerekli.add(k);
        else void this.yilGetir(k).catch(() => undefined);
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

  /** Diğer cihazların yazdığı yılları okur; sunucuya ulaşılamazsa false. */
  private async revizyonKontrol(): Promise<boolean> {
    const { data, error } = await supabase().from('donem_durumu').select('yil, revizyon, surum').eq('firma_id', this.firma);
    if (error || !data) return false;
    let yeniYil = false;
    for (const r of data as Durum[]) {
      if (r.surum > BULUT_SURUM) this.durumGuncelle({ yeniSurum: true });
      const k = String(r.yil);
      if (!this.sunucu.has(k)) yeniYil = true;
      this.sunucu.set(k, r);
      if (!this.yuklenen.has(k)) continue; // bu cihazda açılmamış yıl indirilmez
      if ((this.taban.get(k)?.revizyon ?? 0) >= r.revizyon) continue;
      if (this.ucusta.has(k)) this.kontrolGerekli.add(k);
      else await this.yilGetir(k).catch(() => undefined);
    }
    if (yeniYil) this.yayinla();
    return true;
  }

  /**
   * Yılın sunucudaki yeni satırlarını alıp tabana işler (yalnızca bilinen revizyondan sonra değişenler).
   * `durum` verilmezse önce okunur. Revizyon satırlardan ÖNCE okunur: arada başka bir yazış girerse onun
   * satırları da gelebilir; bir sonraki okuma aynı revizyondan başladığı için eksik kalmaz.
   */
  private async yilGetir(k: string, durum?: Durum, yay = true, yukleme = false) {
    // Yüklenmemiş yıl yalnızca açılırken (`yilYukle`) okunur; arka plan kontrolleri onu indirmez.
    if (!yukleme && this.yuklenmedi(k)) return;
    if (!durum) {
      const { data, error } = await supabase().from('donem_durumu').select('yil, revizyon, surum').eq('firma_id', this.firma).eq('yil', Number(k)).maybeSingle();
      if (error) throw bulutHatasi(error, 'Veriler buluttan alınamadı');
      if (!data) return;
      durum = data as Durum;
    }
    this.sunucu.set(k, durum);
    if (durum.surum > BULUT_SURUM) this.durumGuncelle({ yeniSurum: true }, yay);
    const taban = this.taban.get(k);
    if (taban && taban.revizyon >= durum.revizyon) return;
    const okunan = await satirlariOku(this.firma, Number(k), taban?.revizyon ?? 0);
    if (okunan.surum > BULUT_SURUM) this.durumGuncelle({ yeniSurum: true }, yay);
    const guncel = this.taban.get(k);
    if (guncel && guncel.revizyon >= okunan.revizyon) return; // bu arada kendi yazışımız ilerletti
    const { veri, siralar } = satirlariUygula(guncel?.veri, guncel?.siralar, okunan.satirlar);
    this.taban.set(k, { veri, revizyon: okunan.revizyon, siralar });
    this.onbellekPlanla(k);
    if (yay) this.yilHesapla(k);
  }

  private onbellekAnahtari(k: string) {
    return `${this.firma}|${this.kullaniciId}|${this.nesil}|${k}`;
  }

  /** Yılın tabanını (sunucudaki son bilinen hal) kısa bir gecikmeyle tarayıcı önbelleğine yazar. */
  private onbellekPlanla(k: string) {
    const eski = this.onbellekZamanlayicilari.get(k);
    if (eski) clearTimeout(eski);
    this.onbellekZamanlayicilari.set(
      k,
      setTimeout(() => {
        this.onbellekZamanlayicilari.delete(k);
        const t = this.taban.get(k);
        if (t && !this.durdu) void onbellekYaz(this.onbellekAnahtari(k), { revizyon: t.revizyon, veri: t.veri, siralar: t.siralar });
      }, ONBELLEK_GECIKME),
    );
  }

  /**
   * Firma hâlâ eski düzendeyse (yıl başına tek blok) verisini kayıt tablolarına taşır. Eski blok satırları
   * silinmez (yedek); taşıma başlar başlamaz eski sürümler blok satırına yazamaz. Yarıda kalırsa bir sonraki
   * açılışta baştan yapılır. Başka bir oturum taşıyorsa bitmesi beklenir.
   */
  private async tasimaGerekirse() {
    const durumOku = async () => {
      const { data, error } = await supabase().from('firma_tasima').select('durum, bitis').eq('firma_id', this.firma).maybeSingle();
      if (error) throw bulutHatasi(error, 'Veriler buluttan alınamadı');
      const d = data as { durum?: string; bitis?: string | null } | null;
      this.nesil = d?.bitis ?? '';
      return d?.durum;
    };
    if ((await durumOku()) === 'tamam') return;
    this.durumGuncelle({ bilgi: 'Veriler yeni kayıt yapısına taşınıyor… Bu ilk açılışta bir kez yapılır, sayfayı kapatmayın.' });
    for (let deneme = 0; ; deneme++) {
      const { error } = await supabase().rpc('tasima_baslat', { f: this.firma });
      if (!error) break;
      if (hataKodu(error) === 'MU428' && /zaten/.test(error.message)) return;
      if (hataKodu(error) === 'MU403') {
        throw new Error('Bu firmanın verisi yeni kayıt yapısına taşınmayı bekliyor. Yönetici ya da yazma yetkili bir kullanıcı uygulamayı bir kez açtığında taşınır; sonra tekrar deneyin.');
      }
      if (hataKodu(error) === 'MU428' && deneme < 120) {
        // Başka bir oturum taşıyor: bitmesini bekle.
        await bekle(5000);
        if ((await durumOku()) === 'tamam') return;
        continue;
      }
      throw bulutHatasi(error, 'Veriler yeni yapıya taşınamadı');
    }
    const { data, error } = await supabase().from('donemler').select('yil, veri').eq('firma_id', this.firma);
    if (error) throw bulutHatasi(error, 'Veriler buluttan alınamadı');
    const sayilar: Record<string, Partial<Record<Tablo, number>>> = {};
    for (const r of (data ?? []) as BlokSatiri[]) {
      const k = String(r.yil);
      this.durumGuncelle({ bilgi: `Veriler yeni kayıt yapısına taşınıyor (${k})… Bu ilk açılışta bir kez yapılır, sayfayı kapatmayın.` });
      const durum = this.tamamla(await ac(r.veri));
      const { degisiklikler, sayilar: s } = durumdanSatirlar(durum);
      sayilar[k] = s;
      let rev = 0;
      for (const parca of parcala(degisiklikler, PARCA_BOYUTU)) {
        const yanit = await supabase().rpc('donem_yaz', { f: this.firma, y: r.yil, beklenen: rev, istemci_surum: BULUT_SURUM, aksiyon: 'tasima', degisiklikler: parca });
        if (yanit.error) throw bulutHatasi(yanit.error, 'Veriler yeni yapıya taşınamadı');
        rev = Number(yanit.data);
      }
    }
    const { error: bitis } = await supabase().rpc('tasima_bitir', { f: this.firma, sayilar });
    if (bitis) throw bulutHatasi(bitis, 'Veri taşıması doğrulanamadı');
    await durumOku(); // önbellek anahtarı için taşımanın bitiş zamanı
  }

  private kaydetPlanla(ms: number) {
    if (this.durdu || this.durum.asama !== 'hazir') return;
    if (this.zamanlayici) clearTimeout(this.zamanlayici);
    this.zamanlayici = setTimeout(() => void this.kaydet(), ms);
  }

  private async kaydet() {
    this.zamanlayici = null;
    // Yüklenmemiş yılın bekleyenleri yıl yüklenince yazılır (`yilYukle`).
    for (const [k, l] of this.bekleyen) if (l.length && this.yuklenmedi(k)) this.arkadaYukle(k);
    const yillar = [...this.bekleyen.entries()].filter(([k, l]) => l.length && !this.ucusta.has(k) && !this.yuklenmedi(k)).map(([k]) => k);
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
    if ([...this.bekleyen.entries()].some(([k, l]) => l.length && !this.yuklenmedi(k))) this.kaydetPlanla(0);
    else this.bittiMi();
  }

  private bittiMi() {
    if ([...this.bekleyen.values()].every((l) => !l.length) && !this.ucusta.size) {
      this.bekleyenleriSakla();
      if (this.durum.kaydediliyor) this.durumGuncelle({ kaydediliyor: false });
    }
  }

  /**
   * Bir yılın bekleyen değişikliklerini yazar: tabana göre farkı (değişen kayıtlar) `donem_yaz`'a gönderir.
   * Çakışmada sunucudaki yeni satırları alıp bekleyenleri yeniden uygular ve tekrar dener. Sunucu kural gereği
   * reddederse bekleyenler tek tek gönderilir; reddedilen değişiklik atılır ve kullanıcı uyarılır.
   */
  private async yilKaydet(k: string) {
    this.ucusta.add(k);
    try {
      // Her tur ya bir değişikliği yazar/atar ya da çakışmada sunucudan günceller; yalnızca çakışmalar sayılır.
      for (let cakisma = 0; cakisma <= 5; ) {
        const liste = this.bekleyen.get(k) ?? [];
        if (!liste.length) {
          this.tekTek.delete(k);
          return;
        }
        const taban = this.taban.get(k);
        // Tek tek kipinde yalnızca ilk değişiklik gönderilir (sunucu reddederse yalnızca o atılır).
        const tekTek = this.tekTek.has(k) && liste.length > 1;
        const gonderilen = tekTek ? liste.slice(0, 1) : liste.slice();
        const veri = tekTek ? gonderilen[0]!(taban?.veri, this.yerel) : this.yerel.yillar[k];
        if (!veri) return;
        const { degisiklikler, siralar } = farkHesapla(taban?.veri, taban?.siralar, veri);
        let rev = taban?.revizyon ?? 0;
        // Parça parça yazışta kabul edilen parçalar tabana işlenir (sonraki parça reddedilirse taban sunucuyla aynı kalsın).
        let ara = taban ? { veri: taban.veri, siralar: taban.siralar } : undefined;
        try {
          // Fark yoksa (ör. değişiklik zaten yazılmış) sunucuya gitmeye gerek yok; yeni yıl ise yine de oluşturulur.
          // Sunucu bir parçayı zaman aşımıyla keserse (işlem geri alınır) aynı yer daha küçük parçayla yeniden denenir.
          if (!taban || degisiklikler.length) {
            let boyut = PARCA_BOYUTU;
            let i = 0;
            do {
              const parca = degisiklikler.slice(i, i + boyut);
              try {
                rev = await this.yaz(k, rev, etiket(gonderilen), parca);
              } catch (e) {
                if (zamanAsimiMi(e) && parca.length > EN_KUCUK_PARCA) {
                  boyut = Math.max(EN_KUCUK_PARCA, Math.floor(parca.length / 2));
                  continue;
                }
                throw e;
              }
              ara = satirlariUygula(ara?.veri, ara?.siralar, parca.map(degisikliktenSatir));
              this.taban.set(k, { ...ara, revizyon: rev });
              i += parca.length;
            } while (i < degisiklikler.length);
          }
        } catch (e) {
          const kod = hataKodu(e);
          if (kod === 'MU409') {
            // Çakışma: başka bir cihaz bu yılı değiştirmiş. Yeni satırları al, değişikliklerimizi üzerine uygula.
            cakisma++;
            this.kontrolGerekli.delete(k);
            await this.yilGetir(k);
            if (this.durum.yeniSurum) return;
            continue;
          }
          if (kod === 'MU426' || kod === 'MU428') {
            this.durumGuncelle({ yeniSurum: true });
            return;
          }
          if (kod && KURAL_HATASI.has(kod)) {
            if (gonderilen.length > 1) {
              this.tekTek.add(k);
              continue;
            }
            // Bu değişiklik sunucu kuralına aykırı: atılır, kullanıcı nedenini görür.
            this.bekleyen.set(k, (this.bekleyen.get(k) ?? []).filter((f) => f !== gonderilen[0]));
            this.durum = { ...this.durum, uyari: `${k} yılında bir değişiklik sunucuda kabul edilmedi ve geri alındı: ${(e as Error).message}` };
            this.bekleyenleriSakla();
            this.yilHesapla(k);
            continue;
          }
          throw e;
        }
        this.taban.set(k, { veri, revizyon: rev, siralar });
        this.onbellekPlanla(k);
        // Yazılanlar listeden çıkarılır (o arada eklenenler kalır; sıra kayması olmasın diye kimlikle).
        const yazilan = new Set(gonderilen);
        this.bekleyen.set(k, (this.bekleyen.get(k) ?? []).filter((f) => !yazilan.has(f)));
        this.bekleyenleriSakla();
        if (tekTek) {
          // Ekrandaki hal = yeni taban + kalan bekleyenler.
          this.yilHesapla(k);
          continue;
        }
        // Yazış sürerken eklenen değişiklikler zaten ekranda; yeni taban üzerinde aynı sonucu verir.
        if (this.kontrolGerekli.delete(k)) await this.yilGetir(k);
        if (!(this.bekleyen.get(k) ?? []).length) this.tekTek.delete(k);
        return;
      }
      throw new Error('Kayıt çok kez çakıştı');
    } finally {
      this.ucusta.delete(k);
    }
  }

  /** Tek `donem_yaz` çağrısı; yeni revizyonu döner. Hata sunucu koduyla (`code`) fırlatılır. */
  private async yaz(k: string, beklenen: number, aksiyon: string, degisiklikler: Degisiklik[]): Promise<number> {
    // Askıda kalan istek kaydı sonsuza kadar bekletmesin: süre dolunca iptal edilip yeniden denenir
    // (yazış sunucuda tamamlanmışsa tekrar deneme çakışma olarak görülür ve aksiyonlar güncel verinin üzerine uygulanır).
    const iptal = new AbortController();
    const sure = setTimeout(() => iptal.abort(), YAZMA_ZAMAN_ASIMI);
    try {
      const { data, error } = await supabase()
        .rpc('donem_yaz', { f: this.firma, y: Number(k), beklenen, istemci_surum: BULUT_SURUM, aksiyon, degisiklikler })
        .abortSignal(iptal.signal);
      if (error) throw Object.assign(new Error(error.message), { code: error.code });
      return Number(data);
    } finally {
      clearTimeout(sure);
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
        if (l.every(aksiyonlu)) kayit[k] = { taban, duzen: 'satir', aksiyonlar: l.map((f) => f.aksiyon) };
        else if (this.yerel.yillar[k]) kayit[k] = { taban, duzen: 'satir', veri: this.yerel.yillar[k] };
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
        } else if (b.duzen === 'satir' && taban === b.taban && b.veri) {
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
