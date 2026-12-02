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
