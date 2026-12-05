/* Fatura sayfalarında ortak küçük parçalar. */
import { CARI_ISLEM_ETIKET, FATURA_ODEME_TIPI_ETIKET, FATURA_TARAF, faturaOdemeTipi, type CariKart, type Fatura, type FaturaTuru } from '@muhasebe/shared';
import { cariAdi } from '../cari/cariUi';

export const FATURA_STIL: Record<FaturaTuru, { dot: string; chip: string; kisa: string }> = {
  'satis-faturasi': { dot: 'bg-brand-500', chip: 'bg-brand-50 text-brand-700 ring-brand-500/15', kisa: 'Satış' },
  'alis-faturasi': { dot: 'bg-violet-500', chip: 'bg-violet-50 text-violet-700 ring-violet-500/15', kisa: 'Alış' },
  'satis-iade-faturasi': { dot: 'bg-amber-500', chip: 'bg-amber-50 text-amber-700 ring-amber-500/20', kisa: 'Satış iade' },
  'alis-iade-faturasi': { dot: 'bg-orange-500', chip: 'bg-orange-50 text-orange-700 ring-orange-500/20', kisa: 'Alış iade' },
  'perakende-satis-faturasi': { dot: 'bg-cyan-500', chip: 'bg-cyan-50 text-cyan-700 ring-cyan-500/20', kisa: 'Perakende satış' },
  'perakende-satis-iade-faturasi': { dot: 'bg-rose-500', chip: 'bg-rose-50 text-rose-700 ring-rose-500/15', kisa: 'Perakende iade' },
  'mustahsil-makbuzu': { dot: 'bg-lime-500', chip: 'bg-lime-50 text-lime-700 ring-lime-500/20', kisa: 'Müstahsil' },
};

export function FaturaTurBadge({ tur, uzun }: { tur: FaturaTuru; uzun?: boolean }) {
  const s = FATURA_STIL[tur];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset ${s.chip}`}>
      <span className={`size-1.5 rounded-full ${s.dot}`} />
      {uzun ? CARI_ISLEM_ETIKET[tur] : s.kisa}
    </span>
  );
}

/** Faturanın karşı tarafı: cari kart ya da perakende müşteri. */
export function faturaTaraf(f: Fatura, cariById: (id: string | undefined) => CariKart | undefined) {
  const cari = cariById(f.cariId);
  if (cari) return { ad: cariAdi(cari), alt: cari.kod, cari };
  return { ad: f.musteriAdi || 'Perakende müşteri', alt: f.musteriVergiNo ? `TCKN/VKN ${f.musteriVergiNo}` : 'Cari kartsız', cari: undefined };
}

/** Peşin / vadeli / açık hesap metni (iade faturalarında "—"). */
export function faturaOdemeEtiketi(f: Fatura) {
  const tip = faturaOdemeTipi(f);
  if (!tip) return '—';
  return tip === 'pesin' && FATURA_TARAF[f.tur].perakende ? 'Peşin (kasa)' : FATURA_ODEME_TIPI_ETIKET[tip];
}

/** Fatura numarasını doğal sırayla karşılaştırır (SF-2026-0099 < SF-2026-0100). */
export const belgeNoKarsilastir = (a: string, b: string) => a.localeCompare(b, 'tr-TR', { numeric: true, sensitivity: 'base' });
