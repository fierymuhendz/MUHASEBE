/**
 * Para birimi yardımcıları.
 * Not: Tutarlar hesaplamalarda kuruş (tam sayı) olarak tutulmalı,
 * sadece gösterimde ondalığa çevrilmelidir (kayan nokta hatalarını önlemek için).
 */
export const DEFAULT_CURRENCY = 'TRY' as const;

export function formatMoney(kurus: number, currency: string = DEFAULT_CURRENCY): string {
  return new Intl.NumberFormat('tr-TR', { style: 'currency', currency }).format(kurus / 100);
}

export function toKurus(amount: number): number {
  return Math.round(amount * 100);
}

/**
 * Kullanıcının yazdığı tutarı (örn. "1.234,56", "1234.5", "1 250") kuruşa çevirir.
 * Kayan nokta kullanmadan çevirir; geçersizse null döner.
 */
export function parseKurus(input: string): number | null {
  const s = input.replace(/[\s₺TL]/g, '').trim();
  if (!s) return null;
  // Son ayraç ondalık kabul edilir ("," veya "." ve ardından 1-2 hane).
  const m = /^(-?)([\d.,]*?)(?:[.,](\d{1,2}))?$/.exec(s);
  if (!m) return null;
  const sign = m[1] === '-' ? -1 : 1;
  const intPart = (m[2] ?? '').replace(/[.,]/g, '');
  if (!/^\d*$/.test(intPart)) return null;
  const frac = (m[3] ?? '').padEnd(2, '0');
  if (!intPart && !m[3]) return null;
  return sign * (Number(intPart || '0') * 100 + Number(frac || '0'));
}

/** Kuruşu giriş alanında gösterilecek biçime çevirir ("1.234,56"). */
export function formatKurusInput(kurus: number): string {
  return new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(kurus / 100);
}
