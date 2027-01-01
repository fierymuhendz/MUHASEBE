/**
 * "Zirve'den şimdi eşitle" dinleyicisi: Zirve bilgisayarında sürekli açık durur (Görev Zamanlayıcı
 * "Site Zirve Dinleyici", kur.ps1), birkaç saniyede bir siteye "istek var mı" diye sorar. İstek gelince
 * `zirve-senkron.ps1 -Istek`i çalıştırır ve ilerlemesini siteye yazar. Zirve'ye kendisi bağlanmaz.
 *
 * Betik ilerlemeyi ASCII satırlarla bildirir (`@@ <yıl> <aşama>`); yılın sonucu `durum/sonuc-<yıl>.json`'dadır.
 */
import { spawn } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { girisEpostasi, type ZirveEsitlemeIlerleme, type ZirveEsitlemeYil } from '@muhasebe/shared';

const SORMA_ARALIGI = 4000;
const HATA_ARALIGI = 30_000;
/** Çalışırken siteye "sürüyor" bildirimi; sunucu 2 dakika haber alamazsa isteği yarıda kalmış sayar. */
const NABIZ = 20_000;

export interface DinleAyari {
  supabaseUrl: string;
  anonKey: string;
  kullanici: string;
  sifre: string;
  firma: string;
}

const bekle = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** `@@ 2026 okunuyor` → ilerlemeyi günceller; tanınmayan satır yok sayılır. */
export function ilerlemeSatiri(i: ZirveEsitlemeIlerleme, satir: string, sonucOku: (yil: number) => Partial<ZirveEsitlemeYil> | undefined): ZirveEsitlemeIlerleme {
  const m = /^@@ (\d+) ([a-z-]+)\s*$/.exec(satir);
  if (!m) return i;
  const yil = Number(m[1]);
  const asama = m[2]!;
  if (!yil) return asama === 'sirada' ? { ...i, sirada: true } : asama === 'basladi' ? { ...i, sirada: false } : { ...i, hata: asama };
  const sonuc = asama === 'tamam' || asama === 'hata' || asama === 'guvenlik' ? sonucOku(yil) : undefined;
  return { ...i, yillar: { ...i.yillar, [yil]: { ...sonuc, asama: asama as ZirveEsitlemeYil['asama'] } } };
}

/** Bütün yıllar bittiyse ve hatasızsa tamam (Zirve'de olmayan yıl hata değildir). */
export function esitlemeBasarili(i: ZirveEsitlemeIlerleme, yillar: number[]): boolean {
  const l = yillar.map((y) => i.yillar?.[y]?.asama);
  return !i.hata && l.every((a) => a === 'tamam' || a === 'yok') && l.some((a) => a === 'tamam');
}

export async function dinle(ayar: DinleAyari, klasor: string): Promise<never> {
  const durumKlasor = join(klasor, 'durum');
  mkdirSync(join(klasor, 'log'), { recursive: true });
  const log = (m: string) => {
    const z = new Date();
    const t = new Date(z.getTime() - z.getTimezoneOffset() * 60_000).toISOString();
    appendFileSync(join(klasor, 'log', `zirve-dinleyici-${t.slice(0, 7)}.log`), `${t.slice(0, 19).replace('T', ' ')} ${m}\r\n`);
  };
  let sb: SupabaseClient | null = null;
  let sonHata = '';
  log('Dinleyici başladı');

  const baglan = async () => {
    const yeni = createClient(ayar.supabaseUrl, ayar.anonKey, {
      auth: { persistSession: false, autoRefreshToken: true },
      // Yanıtsız kalan bir istek dinleyiciyi sonsuza dek bekletmesin.
      global: { fetch: (u, o) => fetch(u, { ...o, signal: AbortSignal.timeout(30_000) }) },
    });
    const { error } = await yeni.auth.signInWithPassword({ email: girisEpostasi(ayar.kullanici), password: ayar.sifre });
    if (error) throw new Error(`Siteye giriş yapılamadı: ${error.message}`);
    return yeni;
  };

  const calistir = async (istek: { id: string; yillar: number[] }, baglanti: SupabaseClient) => {
    log(`İstek: ${istek.yillar.join(', ')}`);
    let ilerleme: ZirveEsitlemeIlerleme = {};
    const bildir = async (durum: 'calisiyor' | 'tamam' | 'hata') => {
      const { error } = await baglanti.rpc('zirve_esitle_bildir', { kimlik: istek.id, yeni_durum: durum, yeni_ilerleme: ilerleme });
      if (error) throw new Error(error.message);
    };
    // Bildirimler sırayla gider; ara bildirimin hatası eşitlemeyi durdurmaz.
    let sira: Promise<void> = Promise.resolve();
    const araBildir = () => (sira = sira.then(() => bildir('calisiyor')).catch((e: Error) => log(`İlerleme yazılamadı: ${e.message}`)));
    for (const y of istek.yillar) rmSync(join(durumKlasor, `sonuc-${y}.json`), { force: true });
    const sonucOku = (yil: number) => {
      const yol = join(durumKlasor, `sonuc-${yil}.json`);
      if (!existsSync(yol)) return undefined;
      try {
        return JSON.parse(readFileSync(yol, 'utf8')) as Partial<ZirveEsitlemeYil>;
      } catch {
        return undefined;
      }
    };
    const nabiz = setInterval(araBildir, NABIZ);
    try {
      const p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', join(klasor, 'zirve-senkron.ps1'), '-Istek', '-Yillar', istek.yillar.join(',')], {
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      p.stderr.on('data', (d: Buffer) => log(`powershell: ${d.toString().trim()}`));
      const bitti = new Promise<number | null>((coz, hata) => {
        p.once('error', hata);
        p.once('close', coz);
      });
      bitti.catch(() => undefined);
      for await (const satir of createInterface({ input: p.stdout })) {
        const yeni = ilerlemeSatiri(ilerleme, satir, sonucOku);
        if (yeni !== ilerleme) {
          ilerleme = yeni;
          void araBildir();
        }
      }
      const kod = await bitti;
      if (kod !== 0 && !ilerleme.hata) ilerleme = { ...ilerleme, hata: 'program' };
    } catch (e) {
      log(`HATA: ${(e as Error).message}`);
      ilerleme = { ...ilerleme, hata: 'program' };
    } finally {
      clearInterval(nabiz);
    }
    await sira;
    const durum = esitlemeBasarili(ilerleme, istek.yillar) ? 'tamam' : 'hata';
    for (let n = 1; ; n++) {
      try {
        await bildir(durum);
        break;
      } catch (e) {
        if (n === 5) throw e;
        await bekle(3000);
      }
    }
    log(`İstek bitti: ${durum} ${JSON.stringify(ilerleme)}`);
  };

  for (;;) {
    try {
      sb ??= await baglan();
      const { data, error } = await sb.rpc('zirve_esitle_al', { f: ayar.firma });
      if (error) throw new Error(error.message);
      if (sonHata) log('Bağlantı düzeldi');
      sonHata = '';
      const istek = data as { id: string; yillar: number[] } | null;
      if (istek) await calistir(istek, sb);
      else await bekle(SORMA_ARALIGI);
    } catch (e) {
      const m = (e as Error).message;
      if (m !== sonHata) log(`HATA: ${m}`); // aynı hata günlüğü doldurmasın
      sonHata = m;
      await sb?.auth.stopAutoRefresh().catch(() => undefined);
      sb = null; // yeniden giriş yapılır
      await bekle(HATA_ARALIGI);
    }
  }
}
