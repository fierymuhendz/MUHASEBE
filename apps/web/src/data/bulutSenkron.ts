/**
 * Bulut senkronu: çalışma yıllarının deposunu Supabase `donemler` tablosuyla eşler.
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
import type { State } from './cariStore';
import type { Donemler } from './donemler';
import { SURUM } from './kalicilik';
import { bulutHatasi, supabase } from '@/lib/supabase';

/** Bir yılın deposunu değiştiren işlem (yıl yoksa `s` undefined). `d` = o anki tüm yıllar (devir için). */
export type YilIslemi = (s: State | undefined, d: Donemler) => State;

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
}

const BEKLEYEN_ANAHTAR = 'muhasebe.bulut.bekleyen';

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
    private bos: State,
    private tamamla: (veri: unknown) => State,
    private bildir: (d: Donemler, durum: SenkronDurumu) => void,
  ) {}

  get donemler() {
    return this.yerel;
  }

  /** Sunucudan tüm yılları yükler, anlık bildirimleri açar. */
  async baslat() {
    this.durumGuncelle({ asama: 'yukleniyor', hata: undefined });
    try {
      const { data, error } = await supabase().from('donemler').select('yil, veri, surum, revizyon');
      if (error) throw bulutHatasi(error, 'Veriler buluttan alınamadı');
      for (const r of (data ?? []) as Satir[]) this.satirAl(r, false);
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
    if (this.zamanlayici) clearTimeout(this.zamanlayici);
    if (this.kanal) void supabase().removeChannel(this.kanal);
    this.temizlik.forEach((f) => f());
  }

  /** Sunucuda hiç yıl var mı (ilk kurulumda aktarma sorusu için). */
  get bulutBos() {
    return this.taban.size === 0;
  }

  /** Bir yıla değişiklik uygular; ekran hemen güncellenir, sunucuya arkadan yazılır. */
  uygula(yil: number | string, islem: YilIslemi) {
    if (this.durum.yeniSurum) throw new Error('Uygulamanın yeni sürümü yayınlandı. Değişiklik yapmadan önce sayfayı yenileyin.');
    const k = String(yil);
    const liste = this.bekleyen.get(k) ?? [];
    liste.push(islem);
    this.bekleyen.set(k, liste);
    this.yerel = { yillar: { ...this.yerel.yillar, [k]: islem(this.yerel.yillar[k], this.yerel) } };
    this.bekleyenleriSakla();
    this.bildir(this.yerel, this.durumGuncelle({ kaydediliyor: true }, false));
    this.kaydetPlanla(250);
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
    let s: State | undefined = this.taban.get(k)?.veri;
    for (const f of this.bekleyen.get(k) ?? []) s = f(s, this.yerel);
    const yillar = { ...this.yerel.yillar };
    if (s) yillar[k] = s;
    else delete yillar[k];
    this.yerel = { yillar };
    this.bildir(this.yerel, this.durum);
  }

  private yerelHesapla() {
    const yillar: Record<string, State> = {};
    for (const [k, t] of this.taban) yillar[k] = t.veri;
    this.yerel = { yillar };
    for (const k of this.bekleyen.keys()) this.yilHesapla(k);
  }

  private dinle() {
    this.kanal = supabase()
      .channel('donemler-degisiklik')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'donemler' }, (p) => {
        const yeni = p.new as Partial<Satir> | undefined;
        if (yeni?.yil == null) return;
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
    const { data, error } = await supabase().from('donemler').select('yil, revizyon, surum');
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
    const { data, error } = await supabase().from('donemler').select('yil, veri, surum, revizyon').eq('yil', Number(k)).maybeSingle();
    if (error || !data) return;
    this.satirAl(data as Satir);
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
    await Promise.all(
      yillar.map(async (k) => {
        try {
          await this.yilKaydet(k);
        } catch (e) {
          agHatasi = true;
          console.error('Bulut kaydı başarısız; tekrar denenecek', e);
        }
      }),
    );
    if (agHatasi) {
      this.durumGuncelle({ baglantiYok: true });
      this.kaydetPlanla(this.tekrarBekleme);
      this.tekrarBekleme = Math.min(this.tekrarBekleme * 2, 30_000);
      return;
    }
    this.tekrarBekleme = 1000;
    if (this.durum.baglantiYok) this.durumGuncelle({ baglantiYok: false });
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
        const veri = this.yerel.yillar[k];
        if (!veri) return;
        const taban = this.taban.get(k);
        const yeniRev = (taban?.revizyon ?? 0) + 1;
        let basarili: boolean;
        if (taban) {
          const { data, error } = await supabase()
            .from('donemler')
            .update({ veri, surum: SURUM, revizyon: yeniRev })
            .eq('yil', Number(k))
            .eq('revizyon', taban.revizyon)
            .select('yil');
          if (error) throw error;
          basarili = (data?.length ?? 0) > 0;
        } else {
          const { error } = await supabase().from('donemler').insert({ yil: Number(k), veri, surum: SURUM, revizyon: yeniRev });
          if (error && error.code !== '23505') throw error;
          basarili = !error;
        }
        if (basarili) {
          this.taban.set(k, { veri, revizyon: yeniRev });
          this.bekleyen.set(k, liste.slice(n));
          // Yazış sürerken eklenen değişiklikler zaten ekranda; yeni taban üzerinde aynı sonucu verir.
          this.bekleyenleriSakla();
          if (this.kontrolGerekli.delete(k)) await this.yilGetir(k);
          return;
        }
        // Çakışma: başka bir cihaz bu yılı değiştirmiş. Güncel hali al, değişikliklerimizi üzerine uygula.
        this.kontrolGerekli.delete(k);
        const { data, error } = await supabase().from('donemler').select('yil, veri, surum, revizyon').eq('yil', Number(k)).maybeSingle();
        if (error) throw error;
        if (data) this.satirAl(data as Satir);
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
      const kayit: Record<string, { taban: number | null; veri: State }> = {};
      for (const [k, l] of this.bekleyen) {
        const veri = this.yerel.yillar[k];
        if (l.length && veri) kayit[k] = { taban: this.taban.get(k)?.revizyon ?? null, veri };
      }
      if (Object.keys(kayit).length) localStorage.setItem(BEKLEYEN_ANAHTAR, JSON.stringify(kayit));
      else localStorage.removeItem(BEKLEYEN_ANAHTAR);
    } catch {
      /* depolama dolu/kapalı */
    }
  }

  private bekleyenleriGeriYukle() {
    let ham: string | null = null;
    try {
      ham = localStorage.getItem(BEKLEYEN_ANAHTAR);
    } catch {
      return;
    }
    if (!ham) return;
    try {
      const kayit = JSON.parse(ham) as Record<string, { taban: number | null; veri: unknown }>;
      const cakisan: string[] = [];
      for (const [k, b] of Object.entries(kayit)) {
        const taban = this.taban.get(k)?.revizyon ?? null;
        if (taban === b.taban) {
          const veri = this.tamamla(b.veri);
          this.bekleyen.set(k, [...(this.bekleyen.get(k) ?? []), () => veri]);
          this.yilHesapla(k);
        } else cakisan.push(k);
      }
      if (cakisan.length) {
        localStorage.setItem(`${BEKLEYEN_ANAHTAR}.yedek-${Date.now()}`, ham);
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
