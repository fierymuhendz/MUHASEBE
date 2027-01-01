import { useCallback, useEffect, useRef, useState } from 'react';
import { VARSAYILAN_FIRMA, type ZirveEsitlemeDurumu, type ZirveEsitlemeIlerleme, type ZirveEsitlemeYil } from '@muhasebe/shared';
import { useAuth } from '@/auth/AuthContext';
import { Button, bugunISO } from '@/components/form';
import { bildir } from '@/components/islem/Bildirim';
import { useFirma } from '@/data/firma';
import { BULUT_MODU, bulutHatasi, supabase } from '@/lib/supabase';

/** Açık istek varken / yokken durum sorma aralığı. */
const HIZLI = 2000;
const YAVAS = 20_000;
/** Dinleyici en fazla 25 saniyede bir görünür; bundan uzun sessizlik = bilgisayar ya da program kapalı. */
const CEVRIMDISI_SN = 90;

const GENEL_HATA: Record<string, string> = {
  'sql-kapali': "Zirve'nin veritabanı (SQL Server) şu an kapalı. Zirve bilgisayarında SQL açılınca yeniden deneyin.",
  'yedek-saati': "Zirve 18:50–19:05 arasında yedekleniyor; bu sırada veri çekilmez. 19:05'ten sonra yeniden deneyin.",
  mesgul: 'Otomatik aktarım 15 dakika içinde bitmedi. Biraz sonra yeniden deneyin.',
  program: "Zirve bilgisayarındaki program hata verdi. Yeniden deneyin; sürerse günlüğe (C:\\ZirveSenkron\\log) bakılmalı.",
  'yarida-kaldi': 'Eşitleme yarıda kaldı; Zirve bilgisayarı kapanmış ya da internet kesilmiş olabilir. Yeniden deneyin.',
};

const sayi = (n: number) => n.toLocaleString('tr-TR');
const sureMetni = (sn: number) => (sn < 60 ? `${sn} sn` : `${Math.floor(sn / 60)} dk ${sn % 60} sn`);

function yilMetni(y: ZirveEsitlemeYil | undefined, acik: boolean, istekHatali: boolean): { metin: string; ton: string } {
  const bekleyen = 'text-slate-500';
  switch (y?.asama) {
    case 'okunuyor':
      return acik ? { metin: "Zirve'den okunuyor…", ton: 'text-brand-700' } : { metin: 'Tamamlanmadı', ton: bekleyen };
    case 'yaziliyor':
      return acik ? { metin: 'Karşılaştırılıp siteye yazılıyor…', ton: 'text-brand-700' } : { metin: 'Tamamlanmadı', ton: bekleyen };
    case 'tamam': {
      const degisen = y.degisen ? `${sayi(y.degisen)} kayıt güncellendi` : 'Zaten günceldi';
      if (y.eslesti === false) return { metin: `${degisen}, ama bu sırada yeni değişiklik oldu; yeniden eşitleyin`, ton: 'text-amber-700' };
      return { metin: y.eslesti ? `Zirve ile eşleşti · ${degisen}` : degisen, ton: 'text-emerald-700' };
    }
    case 'yok':
      return { metin: "Zirve'de bu yıl henüz açılmamış", ton: 'text-amber-700' };
    case 'guvenlik':
    case 'hata':
      return { metin: y.mesaj || "Zirve'den okunamadı ya da siteye yazılamadı", ton: 'text-rose-700' };
    default:
      return { metin: acik && !istekHatali ? 'Sırada' : 'Yapılmadı', ton: bekleyen };
  }
}

function durumBasligi(d: NonNullable<ZirveEsitlemeDurumu['istek']>, i: ZirveEsitlemeIlerleme) {
  if (d.durum === 'bekliyor') return 'Zirve bilgisayarının yanıtı bekleniyor…';
  if (d.durum === 'calisiyor') return i.sirada ? 'Süren otomatik aktarımın bitmesi bekleniyor…' : 'Eşitleniyor…';
  const ne = d.bitis ? new Date(d.bitis).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
  return `${d.durum === 'tamam' ? 'Son eşitleme tamamlandı' : 'Son eşitleme tamamlanamadı'}: ${ne} (${sureMetni(d.gecen)})`;
}

/** Ayarlar → "Zirve'den şimdi eşitle": Zirve bilgisayarındaki programa (`tools/zirve-senkron`) istek bırakır ve ilerlemesini gösterir. */
export function ZirveEsitleAyari() {
  const { kullanici } = useAuth();
  const { firma } = useFirma();
  // Zirve bağlantısı yalnızca Merkez'de var.
  if (!BULUT_MODU || kullanici?.rol !== 'admin' || firma !== VARSAYILAN_FIRMA) return null;
  return <Kart firma={firma} />;
}

function Kart({ firma }: { firma: string }) {
  const [durum, setDurum] = useState<ZirveEsitlemeDurumu | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const [gonderiliyor, setGonderiliyor] = useState(false);
  // Bu sayfadan başlatılan istek bitince bildirim gösterilir.
  const izlenen = useRef<string | null>(null);

  const buYil = Number(bugunISO().slice(0, 4));
  const yillar = [buYil - 1, buYil];

  const sor = useCallback(async () => {
    const { data, error } = await supabase().rpc('zirve_esitle_durumu', { f: firma });
    if (error) {
      setHata(
        error.code === 'PGRST202' || error.code === '42883'
          ? 'Bu özellik için Supabase kurulum betiğinin (supabase/kurulum.sql) yeniden çalıştırılması gerekiyor.'
          : bulutHatasi(error, 'Eşitleme durumu alınamadı.').message,
      );
      return;
    }
    const d = data as ZirveEsitlemeDurumu;
    setHata(null);
    setDurum(d);
    if (d.istek && d.istek.id === izlenen.current && (d.istek.durum === 'tamam' || d.istek.durum === 'hata')) {
      izlenen.current = null;
      if (d.istek.durum === 'tamam') bildir('Zirve eşitlemesi tamamlandı');
      else bildir('Zirve eşitlemesi tamamlanamadı', { tur: 'hata' });
    }
  }, [firma]);

  const istek = durum?.istek ?? null;
  const acik = istek?.durum === 'bekliyor' || istek?.durum === 'calisiyor';
  useEffect(() => {
    let bitti = false;
    let zaman = 0;
    const dongu = async () => {
      if (!document.hidden) await sor().catch(() => undefined);
      if (!bitti) zaman = window.setTimeout(() => void dongu(), acik ? HIZLI : YAVAS);
    };
    void dongu();
    return () => {
      bitti = true;
      window.clearTimeout(zaman);
    };
  }, [sor, acik]);

  async function esitle() {
    setHata(null);
    setGonderiliyor(true);
    try {
      const { data, error } = await supabase().rpc('zirve_esitle_iste', { f: firma, istenen: yillar });
      if (error) throw bulutHatasi(error, 'İstek gönderilemedi.');
      izlenen.current = data as string;
      await sor();
    } catch (e) {
      setHata(e instanceof Error ? e.message : 'İstek gönderilemedi.');
    } finally {
      setGonderiliyor(false);
    }
  }

  const ilerleme = istek?.ilerleme ?? {};
  const cevrimdisi = durum !== null && (durum.gorulme === null || durum.gorulme > CEVRIMDISI_SN);
  const elle = istek?.durum === 'tamam' ? istek.yillar.filter((y) => ilerleme.yillar?.[y]?.elle).map((y) => `${y}: ${sayi(ilerleme.yillar![y]!.elle!)}`) : [];

  return (
    <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-900">Zirve ile eşitle</h2>
          <p className="mt-0.5 text-sm text-slate-500">
            {yillar.join(' ve ')} verilerini 5 dakikalık otomatik aktarımı beklemeden Zirve'den çeker. Zirve'de eklenen, değişen ve silinen kayıtlar siteye aynen
            yansır; sitede elle girdiğiniz kayıtlar korunur.
          </p>
        </div>
        <Button className="shrink-0" disabled={acik || gonderiliyor || !durum} onClick={() => void esitle()}>
          {acik || gonderiliyor ? 'Eşitleniyor…' : "Zirve'den şimdi eşitle"}
        </Button>
      </div>

      {hata && <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{hata}</p>}
      {cevrimdisi && (
        <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">
          {durum.gorulme === null
            ? 'Zirve bilgisayarındaki program bu düğmeyi henüz tanımıyor; o bilgisayarda bir kez güncellenmesi gerekiyor.'
            : 'Zirve bilgisayarına şu an ulaşılamıyor (kapalı ya da internetsiz olabilir). Şimdi basarsanız eşitleme, bilgisayar açılınca başlar.'}
        </p>
      )}

      {istek && (
        <div className="mt-3 rounded-xl border border-slate-200 px-3 py-2 text-sm" aria-live="polite">
          <p className="font-medium text-slate-800">
            {durumBasligi(istek, ilerleme)}
            {acik && <span className="ml-2 font-normal text-slate-500 tabular-nums">{sureMetni(istek.gecen)}</span>}
          </p>
          <ul className="mt-1 space-y-0.5">
            {istek.yillar.map((y) => {
              const m = yilMetni(ilerleme.yillar?.[y], acik, Boolean(ilerleme.hata));
              return (
                <li key={y} className="flex gap-2">
                  <span className="w-10 shrink-0 font-medium text-slate-700 tabular-nums">{y}</span>
                  <span className={m.ton}>{m.metin}</span>
                </li>
              );
            })}
          </ul>
          {ilerleme.hata && <p className="mt-1 text-rose-700">{GENEL_HATA[ilerleme.hata] ?? GENEL_HATA.program}</p>}
          {elle.length > 0 && <p className="mt-1 text-xs text-slate-500">Sitede elle girilmiş, Zirve'de olmayan işlem sayısı: {elle.join(', ')}. Bunlar korundu.</p>}
        </div>
      )}
    </div>
  );
}
