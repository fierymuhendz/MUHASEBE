/**
 * Zirve otomatik aktarımı, yazma tarafı: `oku.ps1`'in Zirve SQL Server'ından okuduğu yıl dökümünü (ZirveDokum)
 * buluttaki yılın güncel haline uygular ve yalnızca değişen kayıtları `donem_yaz` ile yazar. Zirve'de değişiklik
 * yoksa hiçbir şey yazılmaz. Sitede elle girilen kayıtlara dokunulmaz (Zirve kayıtları `zirve-aktar` ile yenilenir).
 *
 * Derleme (tek dosya, bağımlılıksız): npm run zirve-senkron:derle  →  tools/zirve-senkron/dist/senkron.mjs
 * Çalıştırma: node senkron.mjs --ayar ayar.json --dokum 2026.json [--deneme]
 *   ayar.json: { "supabaseUrl", "anonKey", "kullanici" (kullanıcı adı ya da e-posta), "sifre", "firma" }
 *   --deneme: yalnızca kaç kaydın değişeceğini yazar, siteye yazmaz.
 *   --sonuc dosya.json: sonucu (değişen kayıt, eşleşme, hata nedeni) dosyaya da yazar.
 * Dinleyici: node senkron.mjs --ayar ayar.json --dinle   ("Zirve'den şimdi eşitle", bkz. dinle.ts)
 * Çıkış kodu: 0 başarılı (değişiklik yoksa da), 1 hata, 2 güvenlik nedeniyle yazılmadı.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { girisEpostasi, zirveDokumMu, type ZirveDokum, type ZirveEsitlemeYil } from '@muhasebe/shared';
import { BOS_DURUM } from '../../apps/web/src/data/bosDurum';
import { durumTamamla } from '../../apps/web/src/data/kalicilik';
import { farkHesapla, satirlariUygula, type Degisiklik, type SunucuSatiri, type Tablo } from '../../apps/web/src/data/satirlar';
import { elleGirilenIslemSayisi, zirveSenkronDurumu } from '../../apps/web/src/data/zirveSenkron';
import type { State } from '../../apps/web/src/data/cariStore';
import { dinle } from './dinle';

/** Buluttaki veri düzeni sürümü (`bulutSenkron.ts` `BULUT_SURUM` ile aynı olmalı). */
const BULUT_SURUM = 6;
const PARCA_BOYUTU = 1000;
const EN_KUCUK_PARCA = 50;
/** Okuma sayfası; sunucu zaman aşımında yarıya iner (en az `EN_KUCUK_OKUMA`). */
const OKUMA_SAYFASI = 2000;
const EN_KUCUK_OKUMA = 100;

interface Ayar {
  supabaseUrl: string;
  anonKey: string;
  kullanici: string;
  sifre: string;
  firma: string;
}

function arg(ad: string): string | undefined {
  const i = process.argv.indexOf(`--${ad}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const log = (m: string) => console.log(`${new Date().toISOString()} ${m}`);

class GuvenlikHatasi extends Error {}

function sonucYaz(s: Omit<ZirveEsitlemeYil, 'asama'>) {
  const yol = arg('sonuc');
  if (yol) writeFileSync(yol, JSON.stringify(s), 'utf8');
}

/** Yılın satırları; `sonra` verilirse yalnızca o revizyondan sonra değişenler (silinenler dahil). */
async function satirlariOku(sb: SupabaseClient, firma: string, yil: number, sonra = 0) {
  const satirlar: SunucuSatiri[] = [];
  let imlec: [string, string] | null = null;
  let ilk: { revizyon: number; surum: number } | null = null;
  let sinir = OKUMA_SAYFASI;
  do {
    const { data, error } = await sb.rpc('donem_oku', { f: firma, y: yil, sonra, imlec_tablo: imlec?.[0] ?? null, imlec_id: imlec?.[1] ?? null, sinir });
    if (error && zamanAsimiMi(error) && sinir > EN_KUCUK_OKUMA) {
      sinir = Math.max(EN_KUCUK_OKUMA, Math.floor(sinir / 2));
      continue;
    }
    if (error) throw new Error(`Bulut okunamadı: ${error.message}`);
    const y = data as { revizyon: number; surum: number; satirlar: [Tablo, string, unknown, number, boolean][]; devam: [string, string] | null };
    ilk ??= { revizyon: Number(y.revizyon), surum: Number(y.surum) };
    for (const [t, id, veri, sira, silindi] of y.satirlar) satirlar.push({ t, id, veri, sira, silindi });
    imlec = y.devam;
  } while (imlec);
  return { satirlar, ...ilk! };
}

function zamanAsimiMi(e: { code?: string; message?: string }) {
  return e.code === '57014' || /statement timeout/i.test(e.message ?? '');
}

/** Değişiklikleri parça parça yazar; zaman aşımında parça küçültülür. Yeni revizyonu döner. */
async function yaz(sb: SupabaseClient, firma: string, yil: number, rev: number, degisiklikler: Degisiklik[]) {
  let boyut = PARCA_BOYUTU;
  let i = 0;
  do {
    const parca = degisiklikler.slice(i, i + boyut);
    const { data, error } = await sb.rpc('donem_yaz', { f: firma, y: yil, beklenen: rev, istemci_surum: BULUT_SURUM, aksiyon: 'zirve-aktar', degisiklikler: parca });
    if (error) {
      if (zamanAsimiMi(error) && parca.length > EN_KUCUK_PARCA) {
        boyut = Math.max(EN_KUCUK_PARCA, Math.floor(parca.length / 2));
        log(`Sunucu zaman aşımı; parça ${boyut} kayda küçültüldü`);
        continue;
      }
      throw Object.assign(new Error(error.message), { code: error.code });
    }
    rev = Number(data);
    i += parca.length;
  } while (i < degisiklikler.length);
  return rev;
}

/** Sitedeki "devir" açılış fişleri Zirve'nin kendi açılışlarıyla çift sayılır: o yıla otomatik yazılmaz. */
function devirKaydiVar(s: State) {
  const devir = (x: { islemId?: string }) => x.islemId?.startsWith('devir-');
  return s.hareketler.some(devir) || s.kasaHareketleri.some(devir) || s.bankaHareketleri.some(devir);
}

async function main() {
  const ayarYolu = arg('ayar');
  if (ayarYolu && process.argv.includes('--dinle')) {
    return dinle(JSON.parse(readFileSync(ayarYolu, 'utf8').replace(/^\uFEFF/, '')) as Ayar, dirname(resolve(ayarYolu)));
  }
  const dokumYolu = arg('dokum');
  const deneme = process.argv.includes('--deneme');
  if (!ayarYolu || !dokumYolu) throw new Error('Kullanım: node senkron.mjs --ayar ayar.json --dokum yil.json [--deneme]');
  const ayar = JSON.parse(readFileSync(ayarYolu, 'utf8').replace(/^﻿/, '')) as Ayar;
  const dokum = JSON.parse(readFileSync(dokumYolu, 'utf8').replace(/^﻿/, '')) as ZirveDokum;
  if (!zirveDokumMu(dokum)) throw new Error('Döküm dosyası Zirve veritabanı dökümü değil');
  const yil = dokum.yil;
  // Boş okunan kart listesi bütün carileri silinmiş gösterir; gerçek bir Zirve yılında cari kartı hep vardır.
  if (!dokum.cariler.length) throw new GuvenlikHatasi(`Zirve'nin ${yil} veritabanında hiç cari kartı okunamadı; sitedeki kayıtlar silinmesin diye aktarım yapılmadı.`);

  const sb = createClient(ayar.supabaseUrl, ayar.anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error: girisHatasi } = await sb.auth.signInWithPassword({ email: girisEpostasi(ayar.kullanici), password: ayar.sifre });
  if (girisHatasi) throw new Error(`Siteye giriş yapılamadı: ${girisHatasi.message}`);

  try {
    for (let deneme_ = 0; deneme_ < 4; deneme_++) {
      const okunan = await satirlariOku(sb, ayar.firma, yil);
      if (okunan.surum > BULUT_SURUM) throw new GuvenlikHatasi('Site daha yeni bir veri sürümünde; aktarım programını güncelleyin.');
      const yilVar = okunan.satirlar.length > 0;
      const taban = satirlariUygula(undefined, undefined, okunan.satirlar);
      const ekran = durumTamamla(BOS_DURUM, taban.veri as unknown as Record<string, unknown>);
      if (devirKaydiVar(ekran)) throw new GuvenlikHatasi(`${yil} yılında sitede yapılmış devir açılışları var; Zirve açılışlarıyla çift sayılmaması için aktarım yapılmadı.`);
      const { veri, onizleme } = zirveSenkronDurumu(ekran, dokum);
      const { degisiklikler } = farkHesapla(yilVar ? taban.veri : undefined, yilVar ? taban.siralar : undefined, veri);
      if (!degisiklikler.length) {
        log(`${yil}: değişiklik yok`);
        sonucYaz({ degisen: 0, eslesti: true, elle: elleGirilenIslemSayisi(veri) });
        return 0;
      }
      const ozet: Record<string, number> = {};
      for (const d of degisiklikler) ozet[`${d.t}${d.v === null ? ' (silinen)' : ''}`] = (ozet[`${d.t}${d.v === null ? ' (silinen)' : ''}`] ?? 0) + 1;
      log(`${yil}: ${degisiklikler.length} kayıt değişecek ${JSON.stringify(ozet)}`);
      for (const u of onizleme.uyarilar.slice(0, 10)) log(`uyarı: ${u}`);
      if (deneme) return 0;
      try {
        const rev = await yaz(sb, ayar.firma, yil, okunan.revizyon, degisiklikler);
        log(`${yil}: yazıldı (revizyon ${rev})`);
        if (arg('sonuc')) {
          // Yazılanlar sunucudan geri okunup dökümle yeniden karşılaştırılır: fark kalmadıysa site Zirve ile eşleşmiştir.
          // Yazış bitti; doğrulama okunamazsa aktarım başarısız sayılmaz.
          let eslesti: boolean | undefined;
          try {
            const sonra = await satirlariOku(sb, ayar.firma, yil, okunan.revizyon);
            const guncel = satirlariUygula(taban.veri, taban.siralar, sonra.satirlar);
            const beklenen = zirveSenkronDurumu(durumTamamla(BOS_DURUM, guncel.veri as unknown as Record<string, unknown>), dokum).veri;
            const kalan = farkHesapla(guncel.veri, guncel.siralar, beklenen).degisiklikler.length;
            eslesti = kalan === 0;
            log(eslesti ? `${yil}: doğrulandı, site Zirve ile eşleşiyor` : `${yil}: doğrulamada ${kalan} kayıt farklı`);
          } catch (e) {
            log(`${yil}: doğrulama yapılamadı: ${(e as Error).message}`);
          }
          sonucYaz({ degisen: degisiklikler.length, ...(eslesti === undefined ? {} : { eslesti }), elle: elleGirilenIslemSayisi(veri) });
        }
        return 0;
      } catch (e) {
        const kod = (e as { code?: string }).code;
        if (kod === 'MU409') {
          log('Bu arada sitede değişiklik yapılmış; güncel veriyle yeniden deneniyor');
          continue;
        }
        if (kod === 'MU426' || kod === 'MU428') throw new GuvenlikHatasi(`Sunucu yazışı kabul etmedi (${kod}): ${(e as Error).message}`);
        throw e;
      }
    }
    throw new Error('Site sürekli değiştiği için yazılamadı; sonraki turda tekrar denenecek');
  } finally {
    // Yalnızca bu oturum: varsayılan (global) çıkış, aynı kullanıcıyla açık duran dinleyicinin oturumunu da kapatır.
    await sb.auth.signOut({ scope: 'local' }).catch(() => undefined);
  }
}

main().then(
  (kod) => process.exit(kod),
  (e) => {
    log(`HATA: ${(e as Error).message}`);
    sonucYaz({ mesaj: (e as Error).message.slice(0, 500) });
    process.exit(e instanceof GuvenlikHatasi ? 2 : 1);
  },
);
