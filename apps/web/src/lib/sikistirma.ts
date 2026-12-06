/**
 * Bulutta saklanan yıl verisinin sıkıştırılması. Büyük yıllar (ör. Zirve tam aktarımı ~20 MB JSON)
 * tek jsonb satırına düz yazılınca sunucu yazışı zaman aşımına uğruyor; gzip ile ~10 kat küçülür.
 * Sıkıştırılmış veri yine jsonb'dir: `{ sikistirma: 'gzip-base64', veri: '<base64>' }`.
 * Tarayıcının kendi `CompressionStream`'i kullanılır (ek paket yok).
 */
const ISARET = 'gzip-base64';

export interface SikistirilmisVeri {
  sikistirma: typeof ISARET;
  veri: string;
}

export function sikistirilmisMi(v: unknown): v is SikistirilmisVeri {
  return !!v && typeof v === 'object' && (v as { sikistirma?: unknown }).sikistirma === ISARET && typeof (v as { veri?: unknown }).veri === 'string';
}

async function akisiOku(akis: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  return new Uint8Array(await new Response(akis).arrayBuffer());
}

function base64Yaz(b: Uint8Array): string {
  let s = '';
  const PARCA = 0x8000;
  for (let i = 0; i < b.length; i += PARCA) s += String.fromCharCode(...b.subarray(i, i + PARCA));
  return btoa(s);
}

function base64Oku(s: string): Uint8Array<ArrayBuffer> {
  const ham = atob(s);
  const b = new Uint8Array(ham.length);
  for (let i = 0; i < ham.length; i++) b[i] = ham.charCodeAt(i);
  return b;
}

/** Veriyi JSON'a çevirip gzip ile sıkıştırır. */
export async function sikistir(v: unknown): Promise<SikistirilmisVeri> {
  const akis = new Blob([JSON.stringify(v)]).stream().pipeThrough(new CompressionStream('gzip'));
  return { sikistirma: ISARET, veri: base64Yaz(await akisiOku(akis)) };
}

/** Sıkıştırılmışsa açar; düz (eski) veri olduğu gibi döner. */
export async function ac(v: unknown): Promise<unknown> {
  if (!sikistirilmisMi(v)) return v;
  const akis = new Blob([base64Oku(v.veri)]).stream().pipeThrough(new DecompressionStream('gzip'));
  return JSON.parse(new TextDecoder().decode(await akisiOku(akis)));
}
