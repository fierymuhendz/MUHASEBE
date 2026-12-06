/*
 * Günlük vade hatırlatması: uygulama açılınca / öne gelince, vadesi gelmiş faturalar ve 3 gün içinde vadesi
 * gelen açık çekler için günde bir kez (firma + yıl başına) bildirim gösterir, simge rozetini günceller.
 * Yalnızca okur; depoya hiçbir şey yazmaz.
 */
import { useEffect, useMemo, useState } from 'react';
import { firmaBul, formatMoney } from '@muhasebe/shared';
import { useCalismaYili, useCariStore } from '@/data/cariStore';
import { useFirma } from '@/data/firma';
import { bugunISO, gunEkle } from '@/components/form';
import { bildirimGoster, bugunIlkMi, rozetAyarla, useBildirimDurumu } from '@/lib/bildirim';

const CEK_GUN = 3;

export interface VadeOzeti {
  tahsil: { adet: number; tutar: number };
  odeme: { adet: number; tutar: number };
  cek: { adet: number; tutar: number };
  /** Rozet sayısı: vadesi bugün ya da geçmiş fatura + çek. */
  acil: number;
}

/** Bugün itibarıyla vadesi gelmiş faturalar ve yakında vadesi gelen açık çekler. */
export function useVadeOzeti(bugun: string): VadeOzeti {
  const store = useCariStore();
  return useMemo(() => {
    const oz: VadeOzeti = { tahsil: { adet: 0, tutar: 0 }, odeme: { adet: 0, tutar: 0 }, cek: { adet: 0, tutar: 0 }, acil: 0 };
    for (const t of store.faturaTakip(bugun)) {
      if (t.durum !== 'vadesi-gelen' || t.kalan <= 0) continue;
      const k = oz[t.yon];
      k.adet += 1;
      k.tutar += t.kalan;
      oz.acil += 1;
    }
    const sinir = gunEkle(bugun, CEK_GUN);
    for (const c of store.cekler) {
      if ((c.durum !== 'portfoy' && c.durum !== 'verildi') || c.vadeTarihi > sinir) continue;
      oz.cek.adet += 1;
      oz.cek.tutar += c.tutar;
      if (c.vadeTarihi <= bugun) oz.acil += 1;
    }
    return oz;
  }, [store, bugun]);
}

/** Bildirim metni; hatırlatılacak bir şey yoksa null. */
export function vadeMetni(oz: VadeOzeti): string | null {
  const parca: string[] = [];
  if (oz.tahsil.adet) parca.push(`${oz.tahsil.adet} tahsilatın vadesi geldi (${formatMoney(oz.tahsil.tutar)})`);
  if (oz.odeme.adet) parca.push(`${oz.odeme.adet} ödemenin vadesi geldi (${formatMoney(oz.odeme.tutar)})`);
  if (oz.cek.adet) parca.push(`${oz.cek.adet} çekin vadesi ${CEK_GUN} gün içinde ya da geçmiş (${formatMoney(oz.cek.tutar)})`);
  return parca.length ? parca.join(' · ') : null;
}

export function VadeHatirlatici() {
  const { firma } = useFirma();
  const { yil } = useCalismaYili();
  const durum = useBildirimDurumu();
  // Gün değişince (uygulama gece açık kaldıysa) ve öne gelince yeniden bakılır.
  const [bugun, setBugun] = useState(() => bugunISO());
  useEffect(() => {
    const yenile = () => document.visibilityState === 'visible' && setBugun(bugunISO());
    document.addEventListener('visibilitychange', yenile);
    const zaman = window.setInterval(yenile, 15 * 60_000);
    return () => {
      document.removeEventListener('visibilitychange', yenile);
      window.clearInterval(zaman);
    };
  }, []);
  const oz = useVadeOzeti(bugun);
  const metin = vadeMetni(oz);

  useEffect(() => {
    if (durum === 'acik') rozetAyarla(oz.acil);
  }, [durum, oz.acil]);

  useEffect(() => {
    if (durum !== 'acik' || !firma || !yil || !metin) return;
    // Veri buluttan yüklenirken art arda değişebilir: kısa bekleyip son hali bildir.
    const zaman = window.setTimeout(() => {
      if (!bugunIlkMi(`${firma}|${yil}`, bugun)) return;
      const ad = firmaBul(firma)?.kisaAd ?? 'Muhasebe';
      void bildirimGoster(`Vade hatırlatması · ${ad}`, metin, { url: '/cari/vade-takibi?liste=gelen', etiket: `vade-${firma}` });
    }, 4000);
    return () => window.clearTimeout(zaman);
  }, [durum, firma, yil, bugun, metin]);

  return null;
}
