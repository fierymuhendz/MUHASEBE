/**
 * Zirve otomatik aktarımı (bkz. `tools/zirve-senkron`): Zirve veritabanı dökümünü bir yılın mevcut deposuna
 * uygular ve yalnızca gerçekten değişen kayıtları verecek yeni hali döner. Aynı döküm tekrar uygulanınca
 * sonuç değişmez (yalnızca aktarım zamanı/oluşturma tarihi farklı olan kayıtlar eski halleriyle kalır);
 * böylece her 5 dakikada bir çalışan aktarım, Zirve'de değişiklik yoksa siteye hiçbir şey yazmaz.
 */
import type { ZirveDokum } from '@muhasebe/shared';
import type { State } from './cariStore';
import { esit } from './satirlar';
import { zirvePaketiUygula } from './zirveAktarim';
import { zirveDokumPaketi, type ZirveDokumOnizleme } from './zirveVeritabani';

/** Her aktarımda yeniden üretilen, içerik sayılmayan alanlar. */
const DAMGA_ALANLARI = ['zaman', 'olusturma'] as const;

function damgasiz(x: unknown): unknown {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return x;
  const k = { ...(x as Record<string, unknown>) };
  for (const a of DAMGA_ALANLARI) delete k[a];
  return k;
}

/**
 * Yeni hali eskisine en yakın tutar: (1) yalnızca zaman damgası farklı kayıtlar eski halleriyle kalır,
 * (2) var olan kayıtlar eski sıralarında kalır; yeni kayıtlar yeni dizide kendilerinden önce gelen kaydın
 * arkasına girer. Sıra değişirse sunucuda o kayıtların sıra değeri de yeniden yazılır; bu yüzden korunur.
 */
export function oncekiHaliKoru(eski: State, yeni: State): State {
  const sonuc = { ...yeni } as Record<string, unknown>;
  for (const [anahtar, dizi] of Object.entries(yeni)) {
    const eskiDizi = (eski as unknown as Record<string, unknown>)[anahtar];
    if (!Array.isArray(dizi) || !Array.isArray(eskiDizi) || dizi === eskiDizi) continue;
    const eskiler = new Map<string, { kayit: unknown; yer: number }>();
    eskiDizi.forEach((x, yer) => {
      const id = (x as { id?: unknown } | null)?.id;
      if (typeof id === 'string') eskiler.set(id, { kayit: x, yer });
    });
    if (!eskiler.size) continue;
    let oncekiYer = -1;
    let ek = 0;
    const sirali = dizi.map((x, i) => {
      const id = (x as { id?: unknown } | null)?.id;
      const e = typeof id === 'string' ? eskiler.get(id) : undefined;
      if (!e) return { kayit: x, yer: oncekiYer, ek: ++ek, i };
      oncekiYer = e.yer;
      ek = 0;
      const kayit = e.kayit === x || !esit(damgasiz(e.kayit), damgasiz(x)) ? x : e.kayit;
      return { kayit, yer: e.yer, ek: 0, i };
    });
    sirali.sort((a, b) => a.yer - b.yer || a.ek - b.ek || a.i - b.i);
    sonuc[anahtar] = sirali.map((x) => x.kayit);
  }
  return sonuc as unknown as State;
}

export interface ZirveSenkronSonucu {
  veri: State;
  onizleme: ZirveDokumOnizleme;
}

/** Dökümü yılın deposuna uygular (Zirve kayıtları yenilenir, elle girilenler kalır). */
export function zirveSenkronDurumu(state: State, d: ZirveDokum, simdi = new Date().toISOString()): ZirveSenkronSonucu {
  const onizleme = zirveDokumPaketi(state, d, simdi);
  const yeni = zirvePaketiUygula(state, onizleme.paket);
  return { veri: oncekiHaliKoru(state, yeni), onizleme };
}
