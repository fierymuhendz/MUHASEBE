/* Çek sayfasında ortak küçük parçalar: durum rozeti, vade dilimleri, kalan gün. */
import { CEK_DURUM_ETIKET, type Cek, type CekDurum } from '@muhasebe/shared';
import { bugunISO, gunEkle } from '@/components/form';

export const DURUM_STIL: Record<CekDurum, string> = {
  portfoy: 'bg-teal-50 text-teal-700 ring-teal-500/20',
  ciro: 'bg-violet-50 text-violet-700 ring-violet-500/20',
  verildi: 'bg-amber-50 text-amber-700 ring-amber-500/20',
  tahsil: 'bg-slate-100 text-slate-600 ring-slate-500/15',
  odendi: 'bg-slate-100 text-slate-600 ring-slate-500/15',
  iade: 'bg-slate-100 text-slate-600 ring-slate-500/15',
};

/** Kısa durum etiketi (tablo için). */
const KISA_ETIKET: Record<CekDurum, string> = { ...CEK_DURUM_ETIKET, verildi: 'Verildi' };

export function DurumRozet({ durum }: { durum: CekDurum }) {
  return <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset ${DURUM_STIL[durum]}`}>{KISA_ETIKET[durum]}</span>;
}

/** Açık çek: henüz tahsil edilmemiş/ödenmemiş, takibi süren çek. Ciro edilen çek elimizden çıkmıştır. */
export const acikMi = (c: Cek) => c.durum === 'portfoy' || c.durum === 'verildi';

export type VadeDilimi = 'gecmis' | 'hafta' | 'ay' | 'gelecek-ay' | 'ileri' | 'kapandi';

export const VADE_DILIM_ETIKET: Record<VadeDilimi, string> = {
  gecmis: 'Vadesi geçmiş',
  hafta: 'Bu hafta',
  ay: 'Bu ay',
  'gelecek-ay': 'Gelecek ay',
  ileri: 'Daha ileri',
  kapandi: 'Geçmiş vadeli (kapanmış)',
};

export const VADE_DILIMLERI = Object.keys(VADE_DILIM_ETIKET) as VadeDilimi[];

/** Bugüne göre hafta (Pzt–Paz) ve ay sınırları. */
export function vadeSinirlari(bugun = bugunISO()) {
  const [y, m, d] = bugun.split('-').map(Number) as [number, number, number];
  const gun = new Date(y, m - 1, d).getDay(); // 0 = Pazar
  const haftaSonu = gunEkle(bugun, gun === 0 ? 0 : 7 - gun);
  const aySonu = bugunISO(new Date(y, m, 0));
  const gelecekAySonu = bugunISO(new Date(y, m + 1, 0));
  return { bugun, haftaSonu, aySonu, gelecekAySonu };
}

/** Vadesi geçmiş ama kapanmış (tahsil/ödeme/ciro) çekler "vadesi geçmiş" sayılmaz, ayrı dilimdedir. */
export function vadeDilimi(c: Cek, s: ReturnType<typeof vadeSinirlari>): VadeDilimi {
  const vade = c.vadeTarihi;
  if (vade < s.bugun) return acikMi(c) ? 'gecmis' : 'kapandi';
  if (vade <= s.haftaSonu) return 'hafta';
  if (vade <= s.aySonu) return 'ay';
  if (vade <= s.gelecekAySonu) return 'gelecek-ay';
  return 'ileri';
}

/** İki ISO tarih arası gün farkı (b − a). */
export function gunFarki(a: string, b: string) {
  const t = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((t(b) - t(a)) / 86_400_000);
}

/** Vadeye kalan gün etiketi; sadece açık çeklerde gösterilir. */
export function KalanGun({ vade, bugun }: { vade: string; bugun: string }) {
  const fark = gunFarki(bugun, vade);
  if (fark < 0) return <span className="rounded-full bg-rose-50 px-1.5 py-0.5 text-[11px] font-medium text-rose-700 ring-1 ring-rose-500/20 ring-inset">{-fark} gün geçti</span>;
  if (fark === 0) return <span className="rounded-full bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-700 ring-1 ring-amber-500/20 ring-inset">Bugün</span>;
  if (fark <= 7) return <span className="rounded-full bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-700 ring-1 ring-amber-500/20 ring-inset">{fark} gün kaldı</span>;
  return <span className="text-[11px] text-slate-500">{fark} gün kaldı</span>;
}
