import { createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt) as (sifre: string, tuz: Buffer, uzunluk: number) => Promise<Buffer>;
const ANAHTAR_UZUNLUK = 64;

/** Şifreyi tuzlu scrypt ile özetler. Biçim: `scrypt$<tuz-hex>$<özet-hex>` */
export async function sifreOzetle(sifre: string): Promise<string> {
  const tuz = randomBytes(16);
  const ozet = await scryptAsync(sifre, tuz, ANAHTAR_UZUNLUK);
  return `scrypt$${tuz.toString('hex')}$${ozet.toString('hex')}`;
}

export async function sifreDogrula(sifre: string, kayitli: string): Promise<boolean> {
  const [alg, tuzHex, ozetHex] = kayitli.split('$');
  if (alg !== 'scrypt' || !tuzHex || !ozetHex) return false;
  const beklenen = Buffer.from(ozetHex, 'hex');
  const ozet = await scryptAsync(sifre, Buffer.from(tuzHex, 'hex'), beklenen.length);
  return ozet.length === beklenen.length && timingSafeEqual(ozet, beklenen);
}

/* ------------------------------------------------------------------ */
/* HS256 JWT (ek bağımlılık olmadan, node:crypto ile)                   */
/* ------------------------------------------------------------------ */

export interface TokenIcerik {
  sub: string;
  rol: string;
  /** Şifre değişince artar; eski tokenlar geçersiz olur. */
  ver: number;
  iat: number;
  exp: number;
}

const b64url = (b: Buffer | string) => Buffer.from(b).toString('base64url');
const imza = (veri: string, anahtar: string) => createHmac('sha256', anahtar).update(veri).digest();

export function tokenUret(
  icerik: Omit<TokenIcerik, 'iat' | 'exp'>,
  anahtar: string,
  sureSaniye: number,
): { token: string; exp: number } {
  const iat = Math.floor(Date.now() / 1000);
  const exp = iat + sureSaniye;
  const govde = `${b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))}.${b64url(JSON.stringify({ ...icerik, iat, exp }))}`;
  return { token: `${govde}.${b64url(imza(govde, anahtar))}`, exp };
}

/** Geçerliyse içeriği, değilse null döner. */
export function tokenCoz(token: string, anahtar: string): TokenIcerik | null {
  const parcalar = token.split('.');
  if (parcalar.length !== 3) return null;
  const [baslik, icerik, gelenImza] = parcalar as [string, string, string];
  const beklenen = imza(`${baslik}.${icerik}`, anahtar);
  const gelen = Buffer.from(gelenImza, 'base64url');
  if (gelen.length !== beklenen.length || !timingSafeEqual(gelen, beklenen)) return null;
  try {
    const h = JSON.parse(Buffer.from(baslik, 'base64url').toString()) as { alg?: string };
    if (h.alg !== 'HS256') return null;
    const veri = JSON.parse(Buffer.from(icerik, 'base64url').toString()) as TokenIcerik;
    if (typeof veri.exp !== 'number' || veri.exp * 1000 <= Date.now()) return null;
    return veri;
  } catch {
    return null;
  }
}
