import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatMoney, zirveCariListesiOku, zirveEkstreOku, type ZirveCariBilgi, type ZirveEkstreSonuc } from '@muhasebe/shared';
import { PageHeader } from '@/components/PageHeader';
import { Button } from '@/components/form';
import { useCalismaYili, useHamDepo } from '@/data/cariStore';
import { zirvePaketiHazirla, zirvePaketiUygula } from '@/data/zirveAktarim';
import { BULUT_MODU } from '@/lib/supabase';
import { pdfSatirlari } from '@/lib/pdfMetin';

interface OkunanDosya {
  ad: string;
  tur: 'ekstre' | 'liste';
  ozet: string;
}

const bakiyeYaz = (k: number) => (k === 0 ? '0,00' : `${formatMoney(Math.abs(k))} ${k > 0 ? '(B)' : '(A)'}`);

export function ZirveAktarPage() {
  const { state, dispatch } = useHamDepo();
  const { yil } = useCalismaYili();
  const [dosyalar, setDosyalar] = useState<OkunanDosya[]>([]);
  const [ekstre, setEkstre] = useState<ZirveEkstreSonuc | null>(null);
  const [liste, setListe] = useState<ZirveCariBilgi[]>([]);
  const [okunuyor, setOkunuyor] = useState<string | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const [sonuc, setSonuc] = useState<string | null>(null);
  const [tumKontroller, setTumKontroller] = useState(false);
  const calismaYili = yil ?? new Date().getFullYear();

  const onizleme = useMemo(
    () => (ekstre || liste.length ? zirvePaketiHazirla(state, ekstre, liste, calismaYili) : null),
    [state, ekstre, liste, calismaYili],
  );
  const hatali = onizleme?.kontroller.filter((k) => !k.tamam) ?? [];

  async function dosyaSec(files: FileList | null) {
    if (!files?.length) return;
    setHata(null);
    setSonuc(null);
    for (const f of Array.from(files)) {
      if (!/\.pdf$/i.test(f.name)) {
        setHata(
          /\.xlsx?$/i.test(f.name)
            ? `${f.name}: Excel dosyası kullanılamıyor. Zirve'nin Excel çıktısı 16.384 satırda kesiliyor (raporun yarısından fazlası eksik kalıyor). Raporu Zirve'den PDF olarak kaydedip yükleyin.`
            : `${f.name}: yalnızca Zirve'den alınmış PDF raporları yüklenebilir.`,
        );
        continue;
      }
      try {
        const satirlar = await pdfSatirlari(f, (s, t) => setOkunuyor(`${f.name} okunuyor… sayfa ${s} / ${t}`));
        const metin = satirlar.slice(0, 15).map((s) => s.metin).join('\n');
        if (/Cari Hesap Listesi/i.test(metin)) {
          const l = zirveCariListesiOku(satirlar);
          if (!l.length) throw new Error('cari listesi okunamadı');
          setListe(l);
          setDosyalar((d) => [...d.filter((x) => x.tur !== 'liste'), { ad: f.name, tur: 'liste', ozet: `${l.length} cari kartı` }]);
        } else if (/Cari Hesap Ekstresi|Cari Kodu\s*:/i.test(metin)) {
          const e = zirveEkstreOku(satirlar);
          if (!e.cariler.length) throw new Error('ekstrede cari bulunamadı');
          setEkstre(e);
          const h = e.cariler.reduce((a, c) => a + c.hareketler.length, 0);
          setDosyalar((d) => [...d.filter((x) => x.tur !== 'ekstre'), { ad: f.name, tur: 'ekstre', ozet: `${e.cariler.length} cari, ${h} hareket` }]);
        } else {
          throw new Error('tanınan bir Zirve raporu değil (Detaylı Cari Durum Raporu ya da Cari Hesap Listesi bekleniyor)');
        }
      } catch (err) {
        setHata(`${f.name}: ${err instanceof Error ? err.message : 'okunamadı'}`);
      } finally {
        setOkunuyor(null);
      }
    }
  }

  function aktar() {
    if (!onizleme) return;
    try {
      // Bulut dışında veri tarayıcıda (localStorage, ~5 MB) tutulur; büyük aktarım sığmaz ve yenilemede kaybolur.
      if (!BULUT_MODU && JSON.stringify(zirvePaketiUygula(state, onizleme.paket)).length > 4_500_000) {
        throw new Error('Bu kadar büyük bir veri yalnızca bulut veritabanında saklanabilir; tarayıcı deposuna sığmaz. Aktarımı bulut bağlantılı sitede yapın.');
      }
      dispatch({ type: 'zirve-aktar', paket: onizleme.paket });
      setSonuc(
        `${onizleme.paket.cariler.length} cari kartı, ${onizleme.hareketSayisi} cari hareketi ve ${onizleme.faturaSayisi} fatura ${calismaYili} yılına aktarıldı.`,
      );
      setEkstre(null);
      setListe([]);
      setDosyalar([]);
    } catch (err) {
      setHata(err instanceof Error ? err.message : 'Aktarım yapılamadı.');
    }
  }

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title="Zirve'den içe aktar"
        description={`Zirve Finansman raporlarını (PDF) yükleyin; cariler, devir bakiyeleri, faturalar ve fişler ${calismaYili} çalışma yılına aktarılır.`}
      />

      <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
        <h2 className="text-sm font-semibold text-slate-900">1. Raporları seçin</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-600">
          <li>
            <b>Detaylı Cari Durum Raporu</b> (cari hesap ekstresi, stok satırlarıyla): devir bakiyeleri, faturalar, tahsilat/ödeme fişleri, havaleler,
            dekontlar ve çekler.
          </li>
          <li>
            <b>Cari Hesap Listesi</b>: vergi dairesi/no ve telefon gibi kart bilgileri (isteğe bağlı).
          </li>
        </ul>
        <p className="mt-2 text-xs text-slate-500">
          Raporları Zirve'de PDF olarak kaydedin (Excel çıktısı uzun raporlarda kesiliyor). Aynı raporu tekrar yüklemek güvenlidir: o carilerin daha önce
          aktarılan kayıtları yenileriyle değişir, çift kayıt oluşmaz; elle girdiğiniz kayıtlar korunur.
        </p>
        <label className="mt-3 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-200 px-4 py-6 text-center hover:border-brand-400 hover:bg-brand-50/40">
          <span className="text-sm font-medium text-brand-700">PDF dosyalarını seçin</span>
          <span className="mt-1 text-xs text-slate-500">Birden fazla dosya seçebilirsiniz</span>
          <input
            type="file"
            accept="application/pdf,.pdf,.xls,.xlsx"
            multiple
            className="sr-only"
            disabled={!!okunuyor}
            onChange={(e) => {
              void dosyaSec(e.target.files);
              e.target.value = '';
            }}
          />
        </label>
        {okunuyor && <p className="mt-3 text-sm text-slate-600">{okunuyor}</p>}
        {hata && <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{hata}</p>}
        {dosyalar.length > 0 && (
          <ul className="mt-3 space-y-1 text-sm">
            {dosyalar.map((d) => (
              <li key={d.tur} className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 px-3 py-2">
                <span className="rounded-full bg-brand-100 px-2 py-0.5 text-xs font-medium text-brand-700">{d.tur === 'ekstre' ? 'Ekstre' : 'Cari listesi'}</span>
                <span className="font-medium text-slate-800">{d.ad}</span>
                <span className="text-slate-500">{d.ozet}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {sonuc && (
        <div className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          <p className="font-medium">{sonuc}</p>
          <p className="mt-1">
            Kontrol için: <Link className="underline" to="/cari">Cari listesi</Link> · <Link className="underline" to="/faturalar">Faturalar</Link> ·{' '}
            <Link className="underline" to="/cari/vade-takibi">Vade takibi</Link>
          </p>
        </div>
      )}

      {onizleme && (
        <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <h2 className="text-sm font-semibold text-slate-900">2. Önizleme</h2>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              ['Yeni cari kartı', onizleme.yeniCari],
              ['Güncellenecek cari', onizleme.guncellenenCari],
              ['Cari hareketi', onizleme.hareketSayisi],
              [`${calismaYili - 1}'ten devir`, onizleme.devirSayisi],
              ['Fatura', onizleme.faturaSayisi],
              ['Açık (ödenmemiş) fatura', onizleme.acikFatura],
              ['Çek', onizleme.cekSayisi],
              ['Yeni stok kartı', onizleme.yeniStok],
            ].map(([e, v]) => (
              <div key={e} className="rounded-xl bg-slate-50 px-3 py-2">
                <div className="text-xs text-slate-500">{e}</div>
                <div className="text-lg font-semibold text-slate-900 tabular-nums">{Number(v).toLocaleString('tr-TR')}</div>
              </div>
            ))}
          </div>

          {onizleme.kontroller.length > 0 && (
            <div className="mt-4">
              <p className={`rounded-xl px-3 py-2 text-sm ${hatali.length ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-800'}`}>
                {hatali.length
                  ? `${onizleme.kontroller.length - hatali.length} / ${onizleme.kontroller.length} carinin bakiyesi Zirve ile aynı. ${hatali.length} caride fark var (aşağıda).`
                  : `Tüm carilerin (${onizleme.kontroller.length}) aktarım sonrası bakiyesi Zirve'deki son bakiyeyle aynı.`}
              </p>
              {(hatali.length > 0 || tumKontroller) && (
                <div className="mt-2 max-h-80 overflow-auto rounded-xl border border-slate-200">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 bg-slate-50 text-left text-xs text-slate-500">
                      <tr>
                        <th className="px-3 py-2">Cari</th>
                        <th className="px-3 py-2 text-right">Hareket</th>
                        <th className="px-3 py-2 text-right">Zirve bakiye</th>
                        <th className="px-3 py-2 text-right">Aktarılan bakiye</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(tumKontroller ? onizleme.kontroller : hatali).map((k) => (
                        <tr key={k.kod} className={k.tamam ? '' : 'bg-amber-50/60'}>
                          <td className="px-3 py-1.5">
                            <span className="text-slate-400">{k.kod}</span> {k.ad}
                          </td>
                          <td className="px-3 py-1.5 text-right tabular-nums">{k.hareket}</td>
                          <td className="px-3 py-1.5 text-right tabular-nums">{bakiyeYaz(k.zirveBakiye)}</td>
                          <td className="px-3 py-1.5 text-right tabular-nums">{bakiyeYaz(k.bakiye)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <button type="button" className="mt-2 text-xs font-medium text-brand-700 hover:underline" onClick={() => setTumKontroller((x) => !x)}>
                {tumKontroller ? 'Yalnızca farkları göster' : 'Tüm carileri göster'}
              </button>
            </div>
          )}

          {onizleme.uyarilar.length > 0 && (
            <details className="mt-4 rounded-xl border border-slate-200 px-3 py-2 text-sm">
              <summary className="cursor-pointer font-medium text-slate-700">Uyarılar ({onizleme.uyarilar.length})</summary>
              <ul className="mt-2 max-h-60 space-y-1 overflow-auto text-xs text-slate-600">
                {onizleme.uyarilar.slice(0, 300).map((u, i) => (
                  <li key={i}>{u}</li>
                ))}
              </ul>
            </details>
          )}

          <div className="mt-4 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
            <p>
              Tahsilat/ödeme fişleri ve havaleler yalnızca cari ekstresine yazılır; kasa ve banka hareketleri Zirve'nin kasa/banka raporlarıyla ayrıca
              aktarılacak. Stok kartları açılır, stok miktarları stok raporuyla gelecek. Ödenmiş görünen faturalar vade takibinde "Zirve aktarımı"
              işaretiyle kapatılır.
            </p>
            {onizleme.yenilenecek > 0 && (
              <p className="mt-1 font-medium text-amber-700">
                Bu carilere daha önce aktarılmış {onizleme.yenilenecek.toLocaleString('tr-TR')} Zirve hareketi yenileriyle değiştirilecek.
              </p>
            )}
          </div>

          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-end">
            <Button
              variant="secondary"
              disabled={!!okunuyor}
              onClick={() => {
                setEkstre(null);
                setListe([]);
                setDosyalar([]);
              }}
            >
              Vazgeç
            </Button>
            <Button onClick={aktar} disabled={!!okunuyor}>
              {calismaYili} yılına aktar
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
