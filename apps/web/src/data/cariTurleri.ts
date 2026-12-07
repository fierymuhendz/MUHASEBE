/* Cari türleri: seçili yılın deposundaki liste (Ayarlar → Cari türleri). */
import { useMemo } from 'react';
import { cariTurEtiketi, type CariTur, type CariTurTanim } from '@muhasebe/shared';
import { useCariStore } from './cariStore';

export interface CariTurleri {
  /** Tüm türler (kaldırılmış ama kartlarda kullanılanlar `pasif`). */
  hepsi: CariTurTanim[];
  /** Yeni kartta seçilebilen türler. */
  aktifler: CariTurTanim[];
  etiket(kod: CariTur): string;
}

export function useCariTurleri(): CariTurleri {
  const { cariTurleri } = useCariStore();
  return useMemo(
    () => ({
      hepsi: cariTurleri,
      aktifler: cariTurleri.filter((t) => !t.pasif),
      etiket: (kod) => cariTurEtiketi(cariTurleri, kod),
    }),
    [cariTurleri],
  );
}

/** Filtre çiplerinde gösterilecek türler: aktifler + kartı olan pasifler + listede olmayan ama kartlarda geçen kodlar. */
export function gorunenTurler(turler: CariTurTanim[], kullanilan: Iterable<CariTur>): CariTurTanim[] {
  const k = new Set(kullanilan);
  const liste = turler.filter((t) => !t.pasif || k.has(t.kod));
  for (const kod of k) if (!turler.some((t) => t.kod === kod)) liste.push({ kod, ad: cariTurEtiketi(turler, kod), onek: '', pasif: true });
  return liste;
}
