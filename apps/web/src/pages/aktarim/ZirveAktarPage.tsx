import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ZIRVE_RAPOR_ETIKET,
  formatMoney,
  zirveBankaOku,
  zirveCariListesiOku,
  zirveCekListesiOku,
  zirveEkstreOku,
  zirveKasaOku,
  zirveRaporTuru,
  zirveStokOku,
  type ZirveRaporTuru,
  type ZirveSatir,
} from '@muhasebe/shared';
import { PageHeader } from '@/components/PageHeader';
import { Button } from '@/components/form';
import { useCalismaYili, useHamDepo } from '@/data/cariStore';
import { zirvePaketiHazirla, zirvePaketiUygula, type ZirveGirdi, type ZirveHesapKontrol } from '@/data/zirveAktarim';
import { BULUT_MODU } from '@/lib/supabase';
import { pdfSatirlari } from '@/lib/pdfMetin';

interface OkunanDosya {
  ad: string;
  tur: ZirveRaporTuru;
  ozet: string;
}

const BOS_GIRDI: ZirveGirdi = { ekstre: null, liste: [] };
const bakiyeYaz = (k: number) => (k === 0 ? '0,00' : `${formatMoney(Math.abs(k))} ${k > 0 ? '(B)' : '(A)'}`);
const sayi = (n: number) => n.toLocaleString('tr-TR');
const miktarYaz = (n: number) => n.toLocaleString('tr-TR', { maximumFractionDigits: 3 });
const RAPOR_SIRASI: ZirveRaporTuru[] = ['cari-ekstre', 'cari-liste', 'kasa', 'banka', 'stok', 'cek-listesi'];

/** Düz metin (PDF'ten kopyalanmış .txt) satırları. */
async function metinSatirlari(dosya: File): Promise<ZirveSatir[]> {
  return (await dosya.text()).split(/\r?\n/).map((metin) => ({ metin }));
}

export function ZirveAktarPage() {
  const { state, dispatch } = useHamDepo();
  const { yil } = useCalismaYili();
  const [dosyalar, setDosyalar] = useState<OkunanDosya[]>([]);
  const [girdi, setGirdi] = useState<ZirveGirdi>(BOS_GIRDI);
  const [okunuyor, setOkunuyor] = useState<string | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const [sonuc, setSonuc] = useState<string | null>(null);
  const [tumKontroller, setTumKontroller] = useState(false);
  const [kapaliSifirla, setKapaliSifirla] = useState(true);
  const calismaYili = yil ?? new Date().getFullYear();

  const yuklendi = !!(girdi.ekstre || girdi.liste.length || girdi.kasa || girdi.banka || girdi.stok || girdi.cekListesi);
  const onizleme = useMemo(
    () => (yuklendi ? zirvePaketiHazirla(state, girdi, calismaYili, { kapaliSifirla }) : null),
    [state, girdi, calismaYili, yuklendi, kapaliSifirla],
  );
  const hatali = onizleme?.kontroller.filter((k) => !k.tamam) ?? [];
  const eksikRaporlar = RAPOR_SIRASI.filter((t) => !dosyalar.some((d) => d.tur === t));

  function temizle() {
    setGirdi(BOS_GIRDI);
    setDosyalar([]);
  }

  async function dosyaSec(files: FileList | null) {
    if (!files?.length) return;
    setHata(null);
    setSonuc(null);
    for (const f of Array.from(files)) {
      const pdf = /\.pdf$/i.test(f.name);
      if (!pdf && !/\.txt$/i.test(f.name)) {
        setHata(
          /\.xlsx?$/i.test(f.name)
            ? `${f.name}: Excel dosyası kullanılamıyor. Zirve'nin Excel çıktısı 16.384 satırda kesiliyor (raporun yarısından fazlası eksik kalıyor). Raporu Zirve'den PDF olarak kaydedip yükleyin.`
            : `${f.name}: yalnızca Zirve'den alınmış PDF raporları (ya da PDF'ten çıkarılmış .txt metni) yüklenebilir.`,
        );
        continue;
      }
      try {
        setOkunuyor(`${f.name} okunuyor…`);
        const satirlar = pdf ? await pdfSatirlari(f, (s, t) => setOkunuyor(`${f.name} okunuyor… sayfa ${s} / ${t}`)) : await metinSatirlari(f);
        const tur = zirveRaporTuru(satirlar);
        let ozet = '';
        let ek: Partial<ZirveGirdi> = {};
        switch (tur) {
          case 'cari-liste': {
            const l = zirveCariListesiOku(satirlar);
            if (!l.length) throw new Error(pdf ? 'cari listesi okunamadı' : 'cari listesi okunamadı (bu rapor için PDF dosyasını yükleyin)');
            ek = { liste: l };
            ozet = `${sayi(l.length)} cari kartı`;
            break;
          }
          case 'cari-ekstre': {
            const e = zirveEkstreOku(satirlar);
            if (!e.cariler.length) throw new Error('ekstrede cari bulunamadı');
            ek = { ekstre: e };
            ozet = `${sayi(e.cariler.length)} cari, ${sayi(e.cariler.reduce((a, c) => a + c.hareketler.length, 0))} hareket`;
            break;
          }
          case 'kasa': {
            const k = zirveKasaOku(satirlar);
            if (!k.kasalar.length) throw new Error('kasa defterinde gün bulunamadı');
            ek = { kasa: k };
            ozet = k.kasalar.map((x) => `${x.ad}: ${sayi(x.gunler.length)} gün, ${sayi(x.kalemler.length)} kalem`).join(' · ');
            break;
          }
          case 'banka': {
            const b = zirveBankaOku(satirlar);
            if (!b.hesaplar.length) throw new Error('banka ekstresinde hesap bulunamadı');
            ek = { banka: b };
            ozet = `${b.hesaplar.length} hesap, ${sayi(b.hesaplar.reduce((a, h) => a + h.hareketler.length, 0))} hareket`;
            break;
          }
          case 'stok': {
            const s = zirveStokOku(satirlar);
            if (!s.kartlar.length) throw new Error('stok ekstresinde kart bulunamadı');
            ek = { stok: s };
            ozet = `${s.kartlar.length} stok kartı, ${sayi(s.kartlar.reduce((a, k) => a + k.hareketler.length, 0))} hareket`;
            break;
          }
          case 'cek-listesi': {
            const c = zirveCekListesiOku(satirlar);
            if (!c.cekler.length) throw new Error('çek listesinde çek bulunamadı');
            ek = { cekListesi: c };
            ozet = `${c.cekler.length} çek satırı`;
            break;
          }
          default:
            throw new Error('tanınan bir Zirve raporu değil (cari ekstresi, cari listesi, kasa defteri, banka ekstresi, stok ekstresi ya da çek listesi bekleniyor)');
        }
        setGirdi((g) => ({ ...g, ...ek }));
        setDosyalar((d) => [...d.filter((x) => x.tur !== tur), { ad: f.name, tur, ozet }].sort((a, b) => RAPOR_SIRASI.indexOf(a.tur) - RAPOR_SIRASI.indexOf(b.tur)));
      } catch (err) {
        setHata(`${f.name}: ${err instanceof Error ? err.message : 'okunamadı'}`);
      } finally {
        setOkunuyor(null);
      }
    }
  }

  function aktar() {
    if (!onizleme) return;
    if (eksikRaporlar.length) {
      setHata(`Aktarım için altı raporun hepsi yüklenmeli. Eksik: ${eksikRaporlar.map((t) => ZIRVE_RAPOR_ETIKET[t]).join(', ')}.`);
      return;
    }
    try {
      // Bulut dışında veri tarayıcıda (localStorage, ~5 MB) tutulur; büyük aktarım sığmaz ve yenilemede kaybolur.
      if (!BULUT_MODU && JSON.stringify(zirvePaketiUygula(state, onizleme.paket)).length > 4_500_000) {
        throw new Error('Bu kadar büyük bir veri yalnızca bulut veritabanında saklanabilir; tarayıcı deposuna sığmaz. Aktarımı bulut bağlantılı sitede yapın.');
      }
      dispatch({ type: 'zirve-aktar', paket: onizleme.paket });
      const parcalar = [
        `${sayi(onizleme.paket.cariler.length)} cari kartı`,
        `${sayi(onizleme.hareketSayisi)} cari hareketi`,
        `${sayi(onizleme.faturaSayisi)} fatura`,
        onizleme.kasaHareketi ? `${sayi(onizleme.kasaHareketi)} kasa hareketi` : '',
        onizleme.bankaHareketi ? `${sayi(onizleme.bankaHareketi)} banka hareketi` : '',
        onizleme.stokHareketi ? `${sayi(onizleme.stokHareketi)} stok hareketi` : '',
        onizleme.cekSayisi ? `${sayi(onizleme.cekSayisi)} çek` : '',
      ].filter(Boolean);
      setSonuc(`${parcalar.join(', ')} ${calismaYili} yılına aktarıldı.`);
      temizle();
    } catch (err) {
      setHata(err instanceof Error ? err.message : 'Aktarım yapılamadı.');
    }
  }

  const hesapKontrol = (tur: ZirveHesapKontrol['tur']) => onizleme?.hesapKontrolleri.filter((k) => k.tur === tur) ?? [];

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title="Zirve'den içe aktar"
        description={`Zirve Finansman raporlarını (PDF) yükleyin; cariler, faturalar, kasa, banka, stok ve çekler ${calismaYili} çalışma yılına aktarılır.`}
      />

      <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
        <h2 className="text-sm font-semibold text-slate-900">1. Raporları seçin</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-600">
          <li>
            <b>Detaylı Cari Durum Raporu</b> (cari hesap ekstresi, stok satırlarıyla): devir bakiyeleri, faturalar, tahsilat/ödeme fişleri, havaleler,
            dekontlar ve çekler.
          </li>
          <li>
            <b>Cari Hesap Listesi</b>: kart bilgileri ve ekstrede olmayan (hesabı kapanmış) carilerin adları.
          </li>
          <li>
            <b>Kasa Defteri</b>, <b>Banka Hesap Ekstresi</b>, <b>Stok Ekstresi</b>, <b>Çek ve Senet Listesi</b>: kasa ve banka hareketleri, stok
            miktarları, perakende satışlar ve çek durumları.
          </li>
        </ul>
        <p className="mt-2 text-xs text-slate-500">
          Raporları Zirve'de PDF olarak kaydedin (Excel çıktısı uzun raporlarda kesiliyor); aktarım için <b>altı raporun hepsi</b> yüklenmelidir, çünkü aynı işlem
          (örn. carideki tahsilat fişi ile kasadaki kalem) tek işlem olarak birbirine bağlanır. Aynı raporu tekrar yüklemek güvenlidir: daha önce
          aktarılan Zirve kayıtları yenileriyle değişir, çift kayıt oluşmaz; elle girdiğiniz kayıtlar korunur.
        </p>
        <label className="mt-3 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-200 px-4 py-6 text-center hover:border-brand-400 hover:bg-brand-50/40">
          <span className="text-sm font-medium text-brand-700">PDF dosyalarını seçin</span>
          <span className="mt-1 text-xs text-slate-500">Birden fazla dosya seçebilirsiniz</span>
          <input
            type="file"
            accept="application/pdf,.pdf,.txt,text/plain,.xls,.xlsx"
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
        <ul className="mt-3 space-y-1 text-sm">
          {RAPOR_SIRASI.map((t) => {
            const d = dosyalar.find((x) => x.tur === t);
            return (
              <li key={t} className={`flex flex-wrap items-center gap-2 rounded-xl px-3 py-2 ${d ? 'bg-emerald-50' : 'bg-slate-50'}`}>
                <span className={`font-semibold ${d ? 'text-emerald-600' : 'text-slate-400'}`}>{d ? '✓' : '○'}</span>
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${d ? 'bg-brand-100 text-brand-700' : 'bg-slate-200 text-slate-600'}`}>
                  {ZIRVE_RAPOR_ETIKET[t]}
                </span>
                {d ? (
                  <>
                    <span className="font-medium text-slate-800">{d.ad}</span>
                    <span className="text-slate-500">{d.ozet}</span>
                  </>
                ) : (
                  <span className="text-slate-500">Yüklenmedi</span>
                )}
              </li>
            );
          })}
        </ul>
        <p className={`mt-2 text-xs font-medium ${eksikRaporlar.length ? 'text-amber-700' : 'text-emerald-700'}`}>
          {eksikRaporlar.length ? `${6 - eksikRaporlar.length} / 6 rapor yüklendi. Aktarım için eksik raporları da yükleyin.` : '6 / 6 rapor yüklendi.'}
        </p>
      </div>

      {sonuc && (
        <div className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          <p className="font-medium">{sonuc}</p>
          <p className="mt-1">
            Kontrol için: <Link className="underline" to="/cari">Cari listesi</Link> · <Link className="underline" to="/faturalar">Faturalar</Link> ·{' '}
            <Link className="underline" to="/kasa">Kasa</Link> · <Link className="underline" to="/banka">Banka</Link> ·{' '}
            <Link className="underline" to="/stok">Stok</Link> · <Link className="underline" to="/cek">Çekler</Link>
          </p>
        </div>
      )}

      {onizleme && (
        <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <h2 className="text-sm font-semibold text-slate-900">2. Önizleme</h2>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(
              [
                ['Yeni cari kartı', onizleme.yeniCari],
                ['Güncellenecek cari', onizleme.guncellenenCari],
                ['Cari hareketi', onizleme.hareketSayisi],
                [`${calismaYili - 1}'ten devir`, onizleme.devirSayisi],
                ['Fatura', onizleme.faturaSayisi],
                ['Perakende fatura', onizleme.perakendeFatura],
                ['Açık (ödenmemiş) fatura', onizleme.acikFatura],
                ['Çek', onizleme.cekSayisi],
                ['Kasa hareketi', onizleme.kasaHareketi],
                ['Banka hareketi', onizleme.bankaHareketi],
                ['Stok hareketi', onizleme.stokHareketi],
                ['Yeni stok kartı', onizleme.yeniStok],
              ] as const
            ).map(([e, v]) => (
              <div key={e} className="rounded-xl bg-slate-50 px-3 py-2">
                <div className="text-xs text-slate-500">{e}</div>
                <div className="text-lg font-semibold text-slate-900 tabular-nums">{sayi(v)}</div>
              </div>
            ))}
          </div>

          {(onizleme.kasaHareketi > 0 || onizleme.bankaHareketi > 0 || onizleme.stokHareketi > 0) && (
            <div className="mt-4 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
              <p className="font-medium text-slate-700">Raporlar arası eşleşme (tek işlem olarak bağlananlar)</p>
              <p className="mt-1">
                Kasa ↔ cari fişi: {sayi(onizleme.eslesme.kasaCari)} · Banka ↔ cari havalesi: {sayi(onizleme.eslesme.bankaCari)} · Kasa ↔ banka transferi:{' '}
                {sayi(onizleme.eslesme.transfer)} · Banka virmanı: {sayi(onizleme.eslesme.virman)} · Perakende satış (kasa + stok):{' '}
                {sayi(onizleme.eslesme.perakende)} · Çek tahsil/ödeme: {sayi(onizleme.eslesme.cek)} · Stok ↔ fatura satırı:{' '}
                {sayi(onizleme.eslesme.stokFatura)} · Diğer giriş/çıkış: {sayi(onizleme.eslesme.diger)}
              </p>
            </div>
          )}

          {(['kasa', 'banka', 'stok'] as const).map((tur) => {
            const l = hesapKontrol(tur);
            if (!l.length) return null;
            const fark = l.filter((k) => !k.tamam);
            const stok = tur === 'stok';
            return (
              <div key={tur} className="mt-4">
                <p className={`rounded-xl px-3 py-2 text-sm ${fark.length ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-800'}`}>
                  {tur === 'kasa' ? 'Kasa' : tur === 'banka' ? 'Banka hesapları' : 'Stok kartları'}:{' '}
                  {fark.length
                    ? `${l.length - fark.length} / ${l.length} kartın bakiyesi Zirve ile aynı; ${fark.length} kartta rapor sırası farkı düzeltme satırıyla kapatıldı.`
                    : `${l.length} kartın tamamının aktarım sonrası bakiyesi Zirve'deki son bakiyeyle aynı.`}
                </p>
                {!stok && (
                  <div className="mt-2 overflow-auto rounded-xl border border-slate-200">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-50 text-left text-xs text-slate-500">
                        <tr>
                          <th className="px-3 py-2">{tur === 'kasa' ? 'Kasa' : 'Hesap'}</th>
                          <th className="px-3 py-2 text-right">Hareket</th>
                          <th className="px-3 py-2 text-right">Zirve bakiye</th>
                          <th className="px-3 py-2 text-right">Aktarılan bakiye</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {l.map((k) => (
                          <tr key={k.kod} className={k.tamam ? '' : 'bg-amber-50/60'}>
                            <td className="px-3 py-1.5">
                              <span className="text-slate-400">{k.kod}</span> {k.ad}
                            </td>
                            <td className="px-3 py-1.5 text-right tabular-nums">{sayi(k.hareket)}</td>
                            <td className="px-3 py-1.5 text-right tabular-nums">{formatMoney(k.zirve)}</td>
                            <td className="px-3 py-1.5 text-right tabular-nums">{formatMoney(k.aktarilan)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {stok && fark.length > 0 && (
                  <ul className="mt-2 space-y-1 text-xs text-slate-600">
                    {fark.map((k) => (
                      <li key={k.kod}>
                        {k.kod} {k.ad}: Zirve {miktarYaz(k.zirve)}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}

          {onizleme.kontroller.length > 0 && (
            <div className="mt-4">
              <p className={`rounded-xl px-3 py-2 text-sm ${hatali.length ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-800'}`}>
                {hatali.length
                  ? `${onizleme.kontroller.length - hatali.length} / ${onizleme.kontroller.length} carinin bakiyesi Zirve ile aynı. ${hatali.length} caride fark var (aşağıda).`
                  : `Ekstredeki tüm carilerin (${onizleme.kontroller.length}) aktarım sonrası bakiyesi Zirve'deki son bakiyeyle aynı.`}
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

          {onizleme.kapaliCariler.length > 0 && (
            <div className="mt-4 rounded-xl border border-slate-200 px-3 py-2 text-sm">
              <p className="font-medium text-slate-800">
                Ekstrede olmayan {sayi(onizleme.kapaliCariler.length)} cari, banka/kasa/stok raporlarından yeniden oluşturuldu
              </p>
              <p className="mt-1 text-xs text-slate-600">
                Cari ekstresi yalnızca bakiyesi olan carileri listeliyor; bu cariler Zirve'de sıfır bakiyeli. Raporlarda devir, dekont ve çekleri
                olmadığı için {sayi(onizleme.kapaliCariler.filter((c) => c.bakiye !== 0).length)} caride fark kalıyor (toplam borç{' '}
                {formatMoney(onizleme.kapaliCariler.reduce((a, c) => a + Math.max(c.bakiye, 0), 0))}, alacak{' '}
                {formatMoney(onizleme.kapaliCariler.reduce((a, c) => a + Math.max(-c.bakiye, 0), 0))}).
              </p>
              {girdi.ekstre && (
                <label className="mt-2 flex items-start gap-2 text-xs text-slate-700">
                  <input type="checkbox" className="mt-0.5" checked={kapaliSifirla} onChange={(e) => setKapaliSifirla(e.target.checked)} />
                  <span>Bu farkları "Zirve kapanış farkı" dekontuyla kapat (cari bakiyeleri Zirve'deki gibi sıfır olur)</span>
                </label>
              )}
              <details className="mt-2 text-xs">
                <summary className="cursor-pointer text-brand-700">Carileri göster</summary>
                <div className="mt-2 max-h-60 overflow-auto">
                  <table className="w-full">
                    <tbody className="divide-y divide-slate-100">
                      {[...onizleme.kapaliCariler]
                        .sort((a, b) => Math.abs(b.bakiye) - Math.abs(a.bakiye))
                        .map((c) => (
                          <tr key={c.kod}>
                            <td className="py-1 pr-2">
                              <span className="text-slate-400">{c.kod}</span> {c.ad}
                            </td>
                            <td className="py-1 pr-2 text-right tabular-nums">{c.hareket} hareket</td>
                            <td className="py-1 text-right tabular-nums">{bakiyeYaz(c.bakiye)}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </div>
          )}

          {onizleme.uyarilar.length > 0 && (
            <details className="mt-4 rounded-xl border border-slate-200 px-3 py-2 text-sm">
              <summary className="cursor-pointer font-medium text-slate-700">Uyarılar ({sayi(onizleme.uyarilar.length)})</summary>
              <ul className="mt-2 max-h-60 space-y-1 overflow-auto text-xs text-slate-600">
                {onizleme.uyarilar.slice(0, 300).map((u, i) => (
                  <li key={i}>{u}</li>
                ))}
              </ul>
            </details>
          )}

          <div className="mt-4 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
            <p>
              Tahsilat/ödeme fişleri kasa kalemleriyle, havaleler banka satırlarıyla, faturalar stok satırlarıyla tek işlem olarak bağlanır. Ödenmiş görünen faturalar vade takibinde
              "Zirve aktarımı" işaretiyle kapatılır.
            </p>
            {onizleme.yenilenecek > 0 && (
              <p className="mt-1 font-medium text-amber-700">Daha önce aktarılmış {sayi(onizleme.yenilenecek)} Zirve kaydı yenileriyle değiştirilecek.</p>
            )}
          </div>

          {eksikRaporlar.length > 0 && (
            <p className="mt-4 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">
              Önizleme yalnızca bilgi içindir. Aktarım için eksik raporlar: {eksikRaporlar.map((t) => ZIRVE_RAPOR_ETIKET[t]).join(', ')}.
            </p>
          )}
          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" disabled={!!okunuyor} onClick={temizle}>
              Vazgeç
            </Button>
            <Button onClick={aktar} disabled={!!okunuyor || eksikRaporlar.length > 0}>
              {calismaYili} yılına aktar
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
