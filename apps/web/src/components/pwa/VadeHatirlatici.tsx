/*
 * Günlük vade hatırlatması: uygulama açılınca / öne gelince, vadesi gelmiş faturalar ve 3 gün içinde vadesi
 * gelen açık çekler için günde bir kez (firma başına) bildirim gösterir, simge rozetini günceller.
 * Yalnızca içinde bulunulan takvim yılı açıkken çalışır (geçmiş yılın kapanmamış kayıtları "bugün" sayılmasın)
 * ve bulut verisi ilk eşitlemeyi bitirdikten sonra bakar. Yalnızca okur; depoya hiçbir şey yazmaz.
 */
import { useEffect, useMemo, useState } from 'react';
import { firmaBul, formatMoney } from '@muhasebe/shared';
import { useBulut, useCalismaYili, useCariStore } from '@/data/cariStore';
import { useFirma } from '@/data/firma';
import { bugunISO, gunEkle } from '@/components/form';
import { bildirimGoster, bugunGosterildi, bugunIsaretle, rozetAyarla, useBildirimDurumu } from '@/lib/bildirim';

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
  const bulut = useBulut();
  const veriHazir = !bulut || bulut.durum.asama === 'hazir';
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
  const buYil = yil === Number(bugun.slice(0, 4));
  const etkin = durum === 'acik' && veriHazir && buYil && !!firma;

  useEffect(() => {
    if (etkin) rozetAyarla(oz.acil);
  }, [etkin, oz.acil]);

  useEffect(() => {
    if (!etkin || !firma || !metin || bugunGosterildi(firma, bugun)) return;
    // Veri art arda değişebilir (açılışta, eşitlemede): kısa bekleyip son hali bildir.
    let iptal = false;
    const zaman = window.setTimeout(async () => {
      if (iptal || bugunGosterildi(firma, bugun)) return;
      const ad = firmaBul(firma)?.kisaAd ?? 'Muhasebe';
      const gosterildi = await bildirimGoster(`Vade hatırlatması · ${ad}`, metin, { url: '/cari/vade-takibi?liste=gelen', etiket: `vade-${firma}` });
      if (gosterildi) bugunIsaretle(firma, bugun);
    }, 4000);
    return () => {
      iptal = true;
      window.clearTimeout(zaman);
    };
  }, [etkin, firma, bugun, metin]);

  return null;
}
