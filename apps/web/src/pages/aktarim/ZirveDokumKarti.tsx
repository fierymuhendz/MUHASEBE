import { useMemo, useState } from 'react';
import { formatMoney, zirveDokumMu, type ZirveDokum } from '@muhasebe/shared';
import { Button } from '@/components/form';
import { useCalismaYili, useHamDepo } from '@/data/cariStore';
import { zirveDokumOku, zirveDokumPaketi } from '@/data/zirveVeritabani';
import { BULUT_MODU } from '@/lib/supabase';

const sayi = (n: number) => n.toLocaleString('tr-TR');

/**
 * Zirve veritabanı dökümünden aktarım (önerilen yol): Zirve'nin yıllık veritabanından alınan tek dosya
 * (.json.gz) seçili çalışma yılına aktarılır. Kayıtlar Zirve'nin kendi bağlantılarıyla geldiği için
 * PDF raporlarındaki eşleştirme tahminleri yoktur.
 */
export function ZirveDokumKarti() {
  const { state, dispatch } = useHamDepo();
  const { yil } = useCalismaYili();
  const [dokum, setDokum] = useState<{ dosya: string; veri: ZirveDokum } | null>(null);
  const [okunuyor, setOkunuyor] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const [sonuc, setSonuc] = useState<string | null>(null);

  const yilUyumsuz = !!dokum && dokum.veri.yil !== yil;
  const onizleme = useMemo(() => (dokum && !yilUyumsuz ? zirveDokumPaketi(state, dokum.veri) : null), [state, dokum, yilUyumsuz]);

  async function sec(files: FileList | null) {
    const f = files?.[0];
    if (!f) return;
    setHata(null);
    setSonuc(null);
    setOkunuyor(true);
    try {
      const v = await zirveDokumOku(f);
      if (!zirveDokumMu(v)) throw new Error('bu dosya bir Zirve veritabanı dökümü değil.');
      setDokum({ dosya: f.name, veri: v });
    } catch (err) {
      setDokum(null);
      setHata(`${f.name}: ${err instanceof Error ? err.message : 'okunamadı'}`);
    } finally {
      setOkunuyor(false);
    }
  }

  function aktar() {
    if (!onizleme) return;
    try {
      if (!BULUT_MODU) {
        throw new Error('Bu kadar büyük bir veri yalnızca bulut veritabanında saklanabilir; tarayıcı deposuna sığmaz. Aktarımı bulut bağlantılı sitede yapın.');
      }
      dispatch({ type: 'zirve-aktar', paket: onizleme.paket });
      setSonuc(
        `${sayi(onizleme.cariSayisi)} cari kartı, ${sayi(onizleme.hareketSayisi)} cari hareketi, ${sayi(onizleme.faturaSayisi)} fatura, ` +
          `${sayi(onizleme.kasaHareketSayisi)} kasa hareketi, ${sayi(onizleme.bankaHareketSayisi)} banka hareketi, ${sayi(onizleme.stokHareketSayisi)} stok hareketi ve ` +
          `${sayi(onizleme.cekSayisi)} çek ${onizleme.yil} yılına aktarıldı. Kayıt bulut veritabanına parça parça yazılıyor; üstteki kayıt göstergesi "kaydedildi" olana kadar sayfayı kapatmayın.`,
      );
      setDokum(null);
    } catch (err) {
      setHata(err instanceof Error ? err.message : 'Aktarım yapılamadı.');
    }
  }

  return (
    <div className="mb-4 rounded-2xl border border-brand-200 bg-white p-4 sm:p-5">
      <h2 className="text-sm font-semibold text-slate-900">Zirve veritabanından aktar (önerilen)</h2>
      <p className="mt-1 text-xs text-slate-500">
        Zirve'nin yıllık veritabanından alınan döküm dosyasını (.json.gz) yükleyin. Cariler, faturalar, kasa, banka, stok ve çekler Zirve'deki
        bağlantılarıyla birlikte {yil} çalışma yılına aktarılır; altı rapora gerek kalmaz. Aynı dökümü tekrar aktarmak güvenlidir.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <label className="cursor-pointer rounded-xl border border-brand-200 bg-brand-50 px-3 py-1.5 text-sm font-medium text-brand-700">
          {dokum ? 'Başka döküm seç' : 'Döküm dosyası seç'}
          <input type="file" accept=".gz,.json,application/json,application/gzip" className="sr-only" disabled={okunuyor} onChange={(e) => { void sec(e.target.files); e.target.value = ''; }} />
        </label>
        {okunuyor && <span className="text-xs text-slate-500">Okunuyor…</span>}
        {dokum && (
          <span className="text-xs text-slate-600">
            {dokum.dosya} · {dokum.veri.firma || 'Zirve'} · {dokum.veri.yil}
          </span>
        )}
      </div>
      {hata && <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{hata}</p>}
      {sonuc && <p className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{sonuc}</p>}
      {yilUyumsuz && dokum && (
        <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Bu döküm {dokum.veri.yil} yılına ait, seçili çalışma yılı {yil}. Önce sağ üstten {dokum.veri.yil} yılını seçin (yoksa yıl seçim ekranından oluşturun), sonra dökümü yeniden
          yükleyin.
        </p>
      )}
      {onizleme && (
        <div className="mt-4 space-y-3">
          <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
            {[
              ['Cari kartı', onizleme.cariSayisi],
              ['Cari hareketi', onizleme.hareketSayisi],
              ['Fatura', onizleme.faturaSayisi],
              ['Kasa hareketi', onizleme.kasaHareketSayisi],
              ['Banka hareketi', onizleme.bankaHareketSayisi],
              ['Stok hareketi', onizleme.stokHareketSayisi],
              ['Çek', onizleme.cekSayisi],
            ].map(([ad, n]) => (
              <div key={ad as string} className="rounded-xl border border-slate-200 px-3 py-2">
                <div className="text-xs text-slate-500">{ad}</div>
                <div className="font-semibold text-slate-900">{sayi(n as number)}</div>
              </div>
            ))}
          </div>
          <div className="tablo-kaydir overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs text-slate-500">
                <tr>
                  <th className="px-3 py-2">{onizleme.yil} yıl sonu bakiyesi</th>
                  <th className="px-3 py-2 text-right">Kayıt</th>
                  <th className="px-3 py-2 text-right">Tutar</th>
                </tr>
              </thead>
              <tbody>
                {onizleme.bakiyeler.map((b) => (
                  <tr key={b.ad} className="border-t border-slate-100">
                    <td className="px-3 py-1.5">{b.ad}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{sayi(b.adet)}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{formatMoney(b.tutar)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {onizleme.uyarilar.length > 0 && (
            <ul className="list-disc space-y-1 rounded-xl bg-amber-50 px-6 py-2 text-xs text-amber-800">
              {onizleme.uyarilar.map((u) => (
                <li key={u}>{u}</li>
              ))}
            </ul>
          )}
          <Button onClick={aktar}>{onizleme.yil} yılına aktar</Button>
        </div>
      )}
    </div>
  );
}
