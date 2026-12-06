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
import { CheckIcon } from '@/components/icons';
import { useCalismaYili, useHamDepo } from '@/data/cariStore';
import { zirvePaketiHazirla, zirvePaketiUygula, type ZirveGirdi, type ZirveHesapKontrol } from '@/data/zirveAktarim';
import { BULUT_MODU } from '@/lib/supabase';
import { pdfSatirlari } from '@/lib/pdfMetin';
import { ZirveDokumKarti } from './ZirveDokumKarti';

/** İstenen altı rapor, Zirve'deki adları ve aktarımdaki katkılarıyla (sıra ekrandaki sıradır). */
const RAPORLAR: { tur: ZirveRaporTuru; icerik: string }[] = [
  { tur: 'cari-ekstre', icerik: 'Devir bakiyeleri, faturalar (stok satırlarıyla), tahsilat/ödeme fişleri, havaleler, dekontlar ve çekler.' },
  { tur: 'cari-liste', icerik: 'Cari kart bilgileri ve ekstrede olmayan (hesabı kapanmış) carilerin adları.' },
  { tur: 'kasa', icerik: 'Kasa hareketleri, perakende satış tahsilatları ve kasa ↔ banka transferleri.' },
  { tur: 'banka', icerik: 'Banka hesapları, havaleler, virmanlar, masraflar ve çek ödemeleri.' },
  { tur: 'stok', icerik: 'Stok kartları, fatura stok hareketleri ve perakende satış satırları.' },
  { tur: 'cek-listesi', icerik: 'Alınan ve verilen çeklerin portföy no, giriş tarihi, cari ve son durumu. Tüm vadeleri kapsayacak tarih aralığıyla alın.' },
];

interface OkunanRapor {
  dosya: string;
  ozet: string;
  veri: ZirveGirdi[keyof ZirveGirdi];
}
type Okunanlar = Partial<Record<ZirveRaporTuru, OkunanRapor>>;

const bakiyeYaz = (k: number) => (k === 0 ? '0,00' : `${formatMoney(Math.abs(k))} ${k > 0 ? '(B)' : '(A)'}`);
const sayi = (n: number) => n.toLocaleString('tr-TR');
const miktarYaz = (n: number) => n.toLocaleString('tr-TR', { maximumFractionDigits: 3 });

/** Dosyayı satırlara çevirir: PDF pdf.js ile, .txt (PDF'ten çıkarılmış metin) satır satır. */
async function satirlariOku(dosya: File, ilerleme: (s: number, t: number) => void): Promise<ZirveSatir[]> {
  if (/\.pdf$/i.test(dosya.name)) return pdfSatirlari(dosya, ilerleme);
  return (await dosya.text()).split(/\r?\n/).map((metin) => ({ metin }));
}

/** Raporu türüne göre okur; boş çıkarsa hata verir. */
function raporuOku(tur: ZirveRaporTuru, satirlar: ZirveSatir[]): Omit<OkunanRapor, 'dosya'> {
  switch (tur) {
    case 'cari-ekstre': {
      const e = zirveEkstreOku(satirlar);
      if (!e.cariler.length) throw new Error('ekstrede cari bulunamadı');
      return { veri: e, ozet: `${sayi(e.cariler.length)} cari, ${sayi(e.cariler.reduce((a, c) => a + c.hareketler.length, 0))} hareket` };
    }
    case 'cari-liste': {
      const l = zirveCariListesiOku(satirlar);
      if (!l.length) throw new Error('cari listesi okunamadı (bu rapor için PDF dosyasını yükleyin)');
      return { veri: l, ozet: `${sayi(l.length)} cari kartı` };
    }
    case 'kasa': {
      const k = zirveKasaOku(satirlar);
      if (!k.kasalar.length) throw new Error('kasa defterinde gün bulunamadı');
      return { veri: k, ozet: k.kasalar.map((x) => `${x.ad}: ${sayi(x.gunler.length)} gün, ${sayi(x.kalemler.length)} kalem`).join(' · ') };
    }
    case 'banka': {
      const b = zirveBankaOku(satirlar);
      if (!b.hesaplar.length) throw new Error('banka ekstresinde hesap bulunamadı');
      return { veri: b, ozet: `${b.hesaplar.length} hesap, ${sayi(b.hesaplar.reduce((a, h) => a + h.hareketler.length, 0))} hareket` };
    }
    case 'stok': {
      const s = zirveStokOku(satirlar);
      if (!s.kartlar.length) throw new Error('stok ekstresinde kart bulunamadı');
      return { veri: s, ozet: `${s.kartlar.length} stok kartı, ${sayi(s.kartlar.reduce((a, k) => a + k.hareketler.length, 0))} hareket` };
    }
    case 'cek-listesi': {
      const c = zirveCekListesiOku(satirlar);
      if (!c.cekler.length) throw new Error('çek raporunda çek bulunamadı');
      const alinan = c.cekler.filter((x) => x.kendi === false).length;
      return {
        veri: c,
        ozet: alinan ? `${alinan} alınan, ${c.cekler.length - alinan} verilen çek` : `${c.cekler.length} çek satırı`,
      };
    }
  }
}

/** Altı rapor da okunduysa aktarım girdisi, değilse null. */
function girdiOlustur(o: Okunanlar): ZirveGirdi | null {
  const v = <T,>(t: ZirveRaporTuru) => o[t]?.veri as T | undefined;
  const ekstre = v<ZirveGirdi['ekstre']>('cari-ekstre');
  const liste = v<ZirveGirdi['liste']>('cari-liste');
  const kasa = v<ZirveGirdi['kasa']>('kasa');
  const banka = v<ZirveGirdi['banka']>('banka');
  const stok = v<ZirveGirdi['stok']>('stok');
  const cekListesi = v<ZirveGirdi['cekListesi']>('cek-listesi');
  if (!ekstre || !liste || !kasa || !banka || !stok || !cekListesi) return null;
  return { ekstre, liste, kasa, banka, stok, cekListesi };
}

export function ZirveAktarPage() {
  const { state, dispatch } = useHamDepo();
  const { yil } = useCalismaYili();
  const [okunanlar, setOkunanlar] = useState<Okunanlar>({});
  const [okunuyor, setOkunuyor] = useState<string | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const [sonuc, setSonuc] = useState<string | null>(null);
  const [tumKontroller, setTumKontroller] = useState(false);
  const [kapaliSifirla, setKapaliSifirla] = useState(true);
  const calismaYili = yil ?? new Date().getFullYear();

  const eksikler = RAPORLAR.filter((r) => !okunanlar[r.tur]);
  const girdi = useMemo(() => girdiOlustur(okunanlar), [okunanlar]);
  const onizleme = useMemo(
    () => (girdi ? zirvePaketiHazirla(state, girdi, calismaYili, { kapaliSifirla }) : null),
    [state, girdi, calismaYili, kapaliSifirla],
  );
  const hatali = onizleme?.kontroller.filter((k) => !k.tamam) ?? [];

  /** Dosyaları okur. `beklenen` verilirse (rapor satırındaki düğme) dosya o rapor olmalıdır. */
  async function dosyaSec(files: FileList | null, beklenen?: ZirveRaporTuru) {
    if (!files?.length) return;
    setHata(null);
    setSonuc(null);
    for (const f of Array.from(files)) {
      if (!/\.(pdf|txt)$/i.test(f.name)) {
        setHata(`${f.name}: yalnızca Zirve'den PDF olarak kaydedilmiş raporlar (ya da PDF'ten çıkarılmış .txt metni) yüklenebilir. Excel çıktısı uzun raporlarda kesildiği için kullanılmaz.`);
        continue;
      }
      try {
        setOkunuyor(`${f.name} okunuyor…`);
        const satirlar = await satirlariOku(f, (s, t) => setOkunuyor(`${f.name} okunuyor… sayfa ${s} / ${t}`));
        const tur = zirveRaporTuru(satirlar);
        if (!tur) throw new Error(`istenen altı Zirve raporundan biri değil (${RAPORLAR.map((r) => ZIRVE_RAPOR_ETIKET[r.tur]).join(', ')})`);
        if (beklenen && tur !== beklenen) throw new Error(`bu dosya "${ZIRVE_RAPOR_ETIKET[beklenen]}" değil, "${ZIRVE_RAPOR_ETIKET[tur]}"; ilgili satıra yüklendi`);
        const okunan = { dosya: f.name, ...raporuOku(tur, satirlar) };
        setOkunanlar((o) => ({ ...o, [tur]: okunan }));
      } catch (err) {
        setHata(`${f.name}: ${err instanceof Error ? err.message : 'okunamadı'}`);
      } finally {
        setOkunuyor(null);
      }
    }
  }

  function kaldir(tur: ZirveRaporTuru) {
    setOkunanlar(({ [tur]: _, ...kalan }) => kalan);
  }

  function aktar() {
    if (!onizleme || eksikler.length) {
      setHata(`Aktarım için altı raporun hepsi yüklenmeli. Eksik: ${eksikler.map((r) => ZIRVE_RAPOR_ETIKET[r.tur]).join(', ')}.`);
      return;
    }
    try {
      // Bulut dışında veri tarayıcıda (localStorage, ~5 MB) tutulur; büyük aktarım sığmaz ve yenilemede kaybolur.
      if (!BULUT_MODU && JSON.stringify(zirvePaketiUygula(state, onizleme.paket)).length > 4_500_000) {
        throw new Error('Bu kadar büyük bir veri yalnızca bulut veritabanında saklanabilir; tarayıcı deposuna sığmaz. Aktarımı bulut bağlantılı sitede yapın.');
      }
      dispatch({ type: 'zirve-aktar', paket: onizleme.paket });
      setSonuc(
        `${sayi(onizleme.paket.cariler.length)} cari kartı, ${sayi(onizleme.hareketSayisi)} cari hareketi, ${sayi(onizleme.faturaSayisi)} fatura, ` +
          `${sayi(onizleme.kasaHareketi)} kasa hareketi, ${sayi(onizleme.bankaHareketi)} banka hareketi, ${sayi(onizleme.stokHareketi)} stok hareketi ve ` +
          `${sayi(onizleme.cekSayisi)} çek ${calismaYili} yılına aktarıldı.`,
      );
      setOkunanlar({});
    } catch (err) {
      setHata(err instanceof Error ? err.message : 'Aktarım yapılamadı.');
    }
  }

  const hesapKontrol = (tur: ZirveHesapKontrol['tur']) => onizleme?.hesapKontrolleri.filter((k) => k.tur === tur) ?? [];

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title="Zirve'den içe aktar"
        description={`Zirve'den alınan altı raporu (PDF) yükleyin; cariler, faturalar, kasa, banka, stok ve çekler ${calismaYili} çalışma yılına aktarılır.`}
      />

      <ZirveDokumKarti />

      <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
        <h2 className="text-sm font-semibold text-slate-900">Ya da: altı raporu (PDF) yükleyin</h2>
        <p className="mt-1 text-xs text-slate-500">
          Raporları Zirve'de PDF olarak kaydedin. Altı raporun hepsi yüklenmeden aktarım yapılmaz, çünkü aynı işlem (örn. carideki tahsilat fişi ile
          kasadaki kalem) tek işlem olarak birbirine bağlanır. Aynı raporları tekrar aktarmak güvenlidir: önceki Zirve kayıtları yenileriyle değişir,
          elle girdiğiniz kayıtlar korunur.
        </p>
        <ol className="mt-3 space-y-2">
          {RAPORLAR.map((r, i) => {
            const o = okunanlar[r.tur];
            return (
              <li key={r.tur} className={`rounded-xl border px-3 py-2.5 ${o ? 'border-emerald-200 bg-emerald-50/60' : 'border-slate-200'}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${o ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-600'}`}
                  >
                    {o ? <CheckIcon className="size-3.5" /> : i + 1}
                  </span>
                  <span className="font-medium text-slate-900">{ZIRVE_RAPOR_ETIKET[r.tur]}</span>
                  <span className="ml-auto flex items-center gap-2">
                    {o && (
                      <button type="button" className="text-xs text-slate-500 hover:text-rose-600" disabled={!!okunuyor} onClick={() => kaldir(r.tur)}>
                        Kaldır
                      </button>
                    )}
                    <label className={`cursor-pointer rounded-xl border px-2.5 py-1 text-xs font-medium ${o ? 'border-slate-200 text-slate-600' : 'border-brand-200 bg-brand-50 text-brand-700'}`}>
                      {o ? 'Değiştir' : 'Dosya seç'}
                      <input
                        type="file"
                        accept="application/pdf,.pdf,.txt,text/plain"
                        className="sr-only"
                        disabled={!!okunuyor}
                        onChange={(e) => {
                          void dosyaSec(e.target.files, r.tur);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </span>
                </div>
                <p className="mt-1 pl-8 text-xs text-slate-500">
                  {o ? (
                    <>
                      <span className="font-medium text-slate-700">{o.dosya}</span> · {o.ozet}
                    </>
                  ) : (
                    r.icerik
                  )}
                </p>
              </li>
            );
          })}
        </ol>
        <label className="mt-3 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-200 px-4 py-4 text-center hover:border-brand-400 hover:bg-brand-50/40">
          <span className="text-sm font-medium text-brand-700">Ya da altı dosyayı birlikte seçin</span>
          <span className="mt-1 text-xs text-slate-500">Hangi dosyanın hangi rapor olduğu kendiliğinden tanınır</span>
          <input
            type="file"
            accept="application/pdf,.pdf,.txt,text/plain"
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
        <p className={`mt-3 rounded-xl px-3 py-2 text-sm font-medium ${eksikler.length ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-800'}`}>
          {eksikler.length
            ? `${6 - eksikler.length} / 6 rapor yüklendi. Eksik: ${eksikler.map((r) => ZIRVE_RAPOR_ETIKET[r.tur]).join(', ')}. Önizleme ve aktarım altı rapor yüklenince açılır.`
            : '6 / 6 rapor yüklendi. Önizlemeyi kontrol edip aktarın.'}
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

          <div className="mt-4 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
            <p className="font-medium text-slate-700">Raporlar arası eşleşme (tek işlem olarak bağlananlar)</p>
            <p className="mt-1">
              Kasa ↔ cari fişi: {sayi(onizleme.eslesme.kasaCari)} · Banka ↔ cari havalesi: {sayi(onizleme.eslesme.bankaCari)} · Kasa ↔ banka transferi:{' '}
              {sayi(onizleme.eslesme.transfer)} · Banka virmanı: {sayi(onizleme.eslesme.virman)} · Perakende satış (kasa + stok):{' '}
              {sayi(onizleme.eslesme.perakende)} · Çek tahsil/ödeme: {sayi(onizleme.eslesme.cek)} · Stok ↔ fatura satırı:{' '}
              {sayi(onizleme.eslesme.stokFatura)} · Diğer giriş/çıkış: {sayi(onizleme.eslesme.diger)}
            </p>
          </div>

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
                  <div className="tablo-kaydir mt-2 overflow-auto rounded-xl border border-slate-200">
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
                <div className="tablo-kaydir mt-2 max-h-80 overflow-auto overscroll-contain rounded-xl border border-slate-200">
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
              <label className="mt-2 flex items-start gap-2 text-xs text-slate-700">
                <input type="checkbox" className="mt-0.5" checked={kapaliSifirla} onChange={(e) => setKapaliSifirla(e.target.checked)} />
                <span>Bu farkları "Zirve kapanış farkı" dekontuyla kapat (cari bakiyeleri Zirve'deki gibi sıfır olur)</span>
              </label>
              <details className="mt-2 text-xs">
                <summary className="cursor-pointer text-brand-700">Carileri göster</summary>
                <div className="tablo-kaydir mt-2 max-h-60 overflow-auto overscroll-contain">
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

          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" disabled={!!okunuyor} onClick={() => setOkunanlar({})}>
              Vazgeç
            </Button>
            <Button onClick={aktar} disabled={!!okunuyor || eksikler.length > 0}>
              {calismaYili} yılına aktar
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
