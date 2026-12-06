/**
 * Kasa ve vadesiz banka hesabı eksi bakiye kontrolü (tarih sırasına göre: hiçbir gün sonunda eksiye düşülemez).
 * Yeni işlem, silme, geri yükleme, düzenleme ve bulutta başka bir cihazın yazışından sonra yeniden uygulanan
 * değişiklikler aynı kuralla denetlenir.
 */
import { eksiGunSonu, formatMoney, type BankaHareket, type KasaHareket } from '@muhasebe/shared';
import type { State } from './cariStore';

const trTarih = (t: string) => t.split('-').reverse().join('.');

/** `once` → `sonra` geçişinde verilen kasa/banka hesaplarından biri eksiye düşüyorsa hata metni. */
export function eksiBakiyeEngeli(
  once: Pick<State, 'kasaHareketleri' | 'bankaHareketleri'>,
  sonra: Pick<State, 'kasaHareketleri' | 'bankaHareketleri' | 'kasalar' | 'bankaHesaplari'>,
  ids?: { kasa?: Iterable<string>; banka?: Iterable<string> },
): string | undefined {
  const kasaIds = ids?.kasa ?? new Set(sonra.kasaHareketleri.map((h) => h.kasaId));
  for (const id of kasaIds) {
    const satir = (h: KasaHareket) => h.kasaId === id;
    const e = eksiGunSonu(once.kasaHareketleri.filter(satir), sonra.kasaHareketleri.filter(satir));
    if (e) {
      const ad = sonra.kasalar.find((k) => k.id === id)?.ad ?? 'Kasa';
      return `${ad} ${trTarih(e.tarih)} tarihinde eksi bakiyeye düşer (${formatMoney(e.bakiye)}). Kasa hiçbir gün eksi bakiye veremez.`;
    }
  }
  const bankaIds = ids?.banka ?? new Set(sonra.bankaHareketleri.map((h) => h.bankaHesapId));
  for (const id of bankaIds) {
    const satir = (h: BankaHareket) => h.bankaHesapId === id;
    const e = eksiGunSonu(once.bankaHareketleri.filter(satir), sonra.bankaHareketleri.filter(satir));
    if (e) {
      const ad = sonra.bankaHesaplari.find((b) => b.id === id)?.ad ?? 'Banka hesabı';
      return `${ad} ${trTarih(e.tarih)} tarihinde eksi bakiyeye düşer (${formatMoney(e.bakiye)}). Vadesiz hesap hiçbir gün eksi bakiye veremez.`;
    }
  }
  return undefined;
}
