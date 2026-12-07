/* Ayarlar → Cari türleri: tür ekleme, ad/önek değiştirme, kaldırma (kullanımdaysa gizleme) ve geri alma. */
import { useMemo, useState } from 'react';
import { SABIT_CARI_TURLERI, cariTurKoduOlustur, cariTurleriHatasi, onekOner, type CariTur, type CariTurTanim } from '@muhasebe/shared';
import { Modal } from '@/components/Modal';
import { Button, inputClass } from '@/components/form';
import { useCalismaYili, type State } from '@/data/cariStore';
import { useCariTurleri } from '@/data/cariTurleri';
import { turStili } from '../cari/cariUi';

const onekTemizle = (v: string) =>
  v
    .toLocaleUpperCase('tr-TR')
    .replace(/[ÇĞİÖŞÜ]/g, (h) => ({ Ç: 'C', Ğ: 'G', İ: 'I', Ö: 'O', Ş: 'S', Ü: 'U' })[h] ?? h)
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 5);

function kullanimSay(yillar: (State | undefined)[]) {
  const kartlar = new Map<CariTur, Set<string>>();
  for (const v of yillar) {
    for (const c of v?.cariler ?? []) {
      const s = kartlar.get(c.tur) ?? new Set<string>();
      s.add(c.id);
      kartlar.set(c.tur, s);
    }
  }
  return new Map([...kartlar].map(([k, s]) => [k, s.size]));
}

export function CariTurleriAyari() {
  const { yillar, yilVerisi, yillariYukle, cariTurleriKaydet } = useCalismaYili();
  const { hepsi } = useCariTurleri();
  const [yeniAd, setYeniAd] = useState('');
  const [yeniOnek, setYeniOnek] = useState('');
  const [onekElle, setOnekElle] = useState(false);
  const [duzenlenen, setDuzenlenen] = useState<CariTurTanim | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const [bilgi, setBilgi] = useState<string | null>(null);

  // Kullanım çalışma yıllarındaki kartlardan sayılır (aynı kart her yılda bir kez). Bulutta ekranda yalnızca
  // yüklü yıllar sayılır; silmeden önce tüm yıllar yüklenip yeniden sayılır (`kaldir`).
  const kullanim = useMemo(() => kullanimSay(yillar.map((y) => yilVerisi(y))), [yillar, yilVerisi]);

  function kaydet(liste: CariTurTanim[], mesaj: string) {
    setHata(null);
    try {
      cariTurleriKaydet(liste);
      setBilgi(mesaj);
      return true;
    } catch (e) {
      setBilgi(null);
      setHata(e instanceof Error ? e.message : 'Kaydedilemedi.');
      return false;
    }
  }

  function ekle() {
    const ad = yeniAd.trim();
    if (!ad) return setHata('Tür adı yazın.');
    let onek = yeniOnek || onekOner(ad);
    // Otomatik önek başka türde varsa sonuna sayı eklenir (MUS → MUS2).
    for (let i = 2; !yeniOnek && hepsi.some((t) => t.onek === onek); i++) onek = `${onekOner(ad)}${i}`;
    const tur: CariTurTanim = { kod: cariTurKoduOlustur(ad, hepsi), ad, onek };
    if (kaydet([...hepsi, tur], `"${ad}" türü eklendi. Yeni carilerin kodu ${onek}-0001 biçiminde başlar.`)) {
      setYeniAd('');
      setYeniOnek('');
      setOnekElle(false);
    }
  }

  async function kaldir(t: CariTurTanim) {
    let adet: number;
    try {
      adet = kullanimSay(Object.values(await yillariYukle(yillar))).get(t.kod) ?? 0;
    } catch (e) {
      setBilgi(null);
      setHata(e instanceof Error ? e.message : 'Çalışma yılları yüklenemedi.');
      return;
    }
    if (adet) {
      kaydet(
        hepsi.map((x) => (x.kod === t.kod ? { ...x, pasif: true } : x)),
        `"${t.ad}" ${adet} cari kartında kullanıldığı için silinmedi, kaldırıldı: yeni kartlarda seçilemez, mevcut kartlar ve raporlar bu türle kalır.`,
      );
    } else {
      kaydet(
        hepsi.filter((x) => x.kod !== t.kod),
        `"${t.ad}" türü silindi.`,
      );
    }
  }

  const geriAl = (t: CariTurTanim) =>
    kaydet(
      hepsi.map((x) => (x.kod === t.kod ? { ...x, pasif: undefined } : x)),
      `"${t.ad}" yeniden kullanımda.`,
    );

  const onizleOnek = yeniOnek || (yeniAd.trim() ? onekOner(yeniAd) : '');

  return (
    <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <h2 className="text-sm font-semibold text-slate-900">Cari türleri</h2>
      <p className="mt-0.5 text-sm text-slate-500">
        Cari kartlarında, cari listesi filtrelerinde ve Genel Durum raporunda kullanılan türler. Tüm çalışma yıllarında geçerlidir. Kartlarda
        kullanılan bir tür kaldırılınca silinmez, yeni kartlarda gizlenir.
      </p>

      <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200">
        {hepsi.map((t) => {
          const adet = kullanim.get(t.kod) ?? 0;
          const sabit = SABIT_CARI_TURLERI.includes(t.kod);
          return (
            <li key={t.kod} className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2.5 ${t.pasif ? 'bg-slate-50' : ''}`}>
              <span className={`size-2.5 shrink-0 rounded-full ${turStili(t.kod).dot} ${t.pasif ? 'opacity-40' : ''}`} />
              <span className="min-w-0 flex-1">
                <span className={`block truncate text-sm font-medium ${t.pasif ? 'text-slate-400 line-through' : 'text-slate-900'}`}>{t.ad}</span>
                <span className="block text-xs text-slate-500">
                  Kod öneki <span className="font-mono">{t.onek}</span> · {adet ? `${adet.toLocaleString('tr-TR')} kart` : 'kart yok'}
                  {t.pasif && ' · kaldırıldı (mevcut kartlarda duruyor)'}
                  {sabit && ' · Zirve aktarımı kullanır, kaldırılamaz'}
                </span>
              </span>
              <span className="flex shrink-0 gap-1.5">
                <Button variant="ghost" className="px-2.5! py-1! text-xs" onClick={() => setDuzenlenen(t)}>
                  Düzenle
                </Button>
                {t.pasif ? (
                  <Button variant="secondary" className="px-2.5! py-1! text-xs" onClick={() => geriAl(t)}>
                    Geri al
                  </Button>
                ) : (
                  !sabit && (
                    <Button variant="ghost" className="px-2.5! py-1! text-xs text-rose-600! hover:bg-rose-50!" onClick={() => void kaldir(t)}>
                      {adet ? 'Kaldır' : 'Sil'}
                    </Button>
                  )
                )}
              </span>
            </li>
          );
        })}
      </ul>

      <form
        className="mt-3 grid gap-2 sm:grid-cols-[1fr_8rem_auto] sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          ekle();
        }}
      >
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600">Yeni tür adı</span>
          <input
            className={inputClass}
            value={yeniAd}
            maxLength={30}
            placeholder="Örn. Bayi"
            onChange={(e) => {
              setYeniAd(e.target.value);
              if (!onekElle) setYeniOnek('');
            }}
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600">Kod öneki</span>
          <input
            className={`${inputClass} font-mono uppercase`}
            value={yeniOnek}
            placeholder={onizleOnek || 'BAY'}
            onChange={(e) => {
              setYeniOnek(onekTemizle(e.target.value));
              setOnekElle(!!e.target.value);
            }}
          />
        </label>
        <Button type="submit" disabled={!yeniAd.trim()}>
          Tür ekle
        </Button>
      </form>

      {hata && <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{hata}</p>}
      {bilgi && <p className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{bilgi}</p>}

      {duzenlenen && (
        <TurDuzenle
          tur={duzenlenen}
          onClose={() => setDuzenlenen(null)}
          onKaydet={(ad, onek) => {
            const liste = hepsi.map((x) => (x.kod === duzenlenen.kod ? { ...x, ad, onek } : x));
            const h = cariTurleriHatasi(liste);
            if (h) return h;
            if (kaydet(liste, `"${ad}" güncellendi.`)) setDuzenlenen(null);
            return null;
          }}
        />
      )}
    </div>
  );
}

function TurDuzenle({ tur, onClose, onKaydet }: { tur: CariTurTanim; onClose: () => void; onKaydet: (ad: string, onek: string) => string | null }) {
  const [ad, setAd] = useState(tur.ad);
  const [onek, setOnek] = useState(tur.onek);
  const [hata, setHata] = useState<string | null>(null);
  const kaydet = () => setHata(onKaydet(ad.trim(), onek));
  return (
    <Modal
      open
      onClose={onClose}
      title="Cari türünü düzenle"
      subtitle="Önek yalnızca yeni açılacak kartların kodunu etkiler; mevcut kodlar değişmez."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Vazgeç
          </Button>
          <Button disabled={!ad.trim()} onClick={kaydet}>
            Kaydet
          </Button>
        </>
      }
    >
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          kaydet();
        }}
      >
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600">Tür adı</span>
          <input className={inputClass} value={ad} maxLength={30} autoFocus onChange={(e) => setAd(e.target.value)} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600">Kod öneki</span>
          <input className={`${inputClass} font-mono uppercase`} value={onek} onChange={(e) => setOnek(onekTemizle(e.target.value))} />
        </label>
        {hata && <p className="text-sm text-rose-600">{hata}</p>}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
