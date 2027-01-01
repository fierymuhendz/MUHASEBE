import { KeyIcon, UserIcon } from '@/components/icons';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/PageHeader';
import { Modal } from '@/components/Modal';
import { Button, inputClass } from '@/components/form';
import { firmaAdi } from '@muhasebe/shared';
import { useFirma } from '@/data/firma';
import { useAuth } from '@/auth/AuthContext';
import { useCalismaYili } from '@/data/cariStore';
import { BULUT_MODU } from '@/lib/supabase';
import { TemaSecimi } from '@/components/TemaDugmesi';
import { CariTurleriAyari } from './CariTurleriAyari';
import { ZirveEsitleAyari } from './ZirveEsitleAyari';
import { MobilUygulamaAyari } from '@/components/pwa/MobilUygulama';

const ONAY_METNI = 'SIFIRLA';

const HESAP_BAGLANTILARI = [
  { to: '/hesap', label: 'Hesabım', icon: KeyIcon, aciklama: 'Profil bilgileri ve şifre değiştirme', adminOnly: false },
  { to: '/kullanicilar', label: 'Kullanıcılar', icon: UserIcon, aciklama: 'Kullanıcı ekleme, onaylama ve silme', adminOnly: true },
];

export function AyarlarPage() {
  const { kullanici } = useAuth();
  const { yil: acikYil, yillar, yilVerisi, yilYuklu, yillariYukle, siteyiSifirla } = useCalismaYili();
  // Sıfırlanacak yıllar: varsayılan yalnızca açık çalışma yılı.
  const [secilen, setSecilen] = useState<number[]>([]);
  const [yukleniyor, setYukleniyor] = useState(false);
  const firmaAd = firmaAdi(useFirma().firma);
  const yonetici = kullanici?.rol === 'admin';
  const [acik, setAcik] = useState(false);
  const [onay, setOnay] = useState('');
  const [anladim, setAnladim] = useState(false);
  const [sonuc, setSonuc] = useState<string | null>(null);
  const [hata, setHata] = useState<string | null>(null);

  const ozet = useMemo(
    () =>
      yillar.map((y) => {
        const v = yilVerisi(y);
        return {
          yil: y,
          yuklu: yilYuklu(y),
          cari: v?.cariler.length ?? 0,
          hareket: (v?.hareketler.length ?? 0) + (v?.kasaHareketleri.length ?? 0) + (v?.bankaHareketleri.length ?? 0) + (v?.stokHareketleri.length ?? 0),
          fatura: v?.faturalar.length ?? 0,
          cek: v?.cekler.length ?? 0,
          stok: v?.stoklar.length ?? 0,
        };
      }),
    [yillar, yilVerisi, yilYuklu],
  );

  function kapat() {
    setAcik(false);
    setSecilen([]);
    setOnay('');
    setAnladim(false);
  }

  const eksikYillar = ozet.filter((o) => !o.yuklu).map((o) => o.yil);
  // Bulutta yalnızca açılan yıllar indirilir; özet ve sıfırlama için diğer yıllar burada istenince yüklenir.
  async function digerYillariYukle() {
    setHata(null);
    setYukleniyor(true);
    try {
      await yillariYukle(eksikYillar);
    } catch (e) {
      setHata(e instanceof Error ? e.message : 'Yıllar yüklenemedi.');
    } finally {
      setYukleniyor(false);
    }
  }

  // Seçilen yıllar özet için yüklenir (bulutta yalnızca açılan yıllar indirilir).
  const secilenEksik = secilen.filter((y) => !yilYuklu(y));
  async function yilSecimi(y: number, secili: boolean) {
    setSecilen((l) => (secili ? [...new Set([...l, y])].sort((a, b) => a - b) : l.filter((x) => x !== y)));
    if (secili && !yilYuklu(y)) {
      setHata(null);
      try {
        await yillariYukle([y]);
      } catch (e) {
        setHata(e instanceof Error ? e.message : 'Yıl yüklenemedi.');
      }
    }
  }

  function sifirlamayiAc() {
    setAcik(true);
    setSecilen(acikYil && yillar.includes(acikYil) ? [acikYil] : []);
  }

  async function sifirla() {
    setHata(null);
    try {
      const liste = [...secilen];
      await siteyiSifirla(liste);
      setSonuc(`${firmaAd}: ${liste.join(', ')} çalışma ${liste.length > 1 ? 'yıllarının' : 'yılının'} tüm kayıtları silindi. Diğer yıllar, kullanıcılar ve girişler aynen duruyor.`);
      kapat();
    } catch (e) {
      setHata(e instanceof Error ? e.message : 'Sıfırlama yapılamadı.');
    }
  }

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Ayarlar" description="Hesabınız, kullanıcılar, görünüm, mobil uygulama, cari türleri, çalışma yılları ve site verileri" />

      <ZirveEsitleAyari />

      <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
        <h2 className="text-sm font-semibold text-slate-900">Hesap ve kullanıcılar</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {HESAP_BAGLANTILARI.filter((b) => !b.adminOnly || yonetici).map((b) => (
            <Link
              key={b.to}
              to={b.to}
              className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 hover:border-brand-300 hover:bg-brand-50"
            >
              <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-600">
                <b.icon className="size-4.5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-slate-900">{b.label}</span>
                <span className="block text-xs text-slate-500">{b.aciklama}</span>
              </span>
              <span aria-hidden className="text-slate-400">
                →
              </span>
            </Link>
          ))}
        </div>
      </div>

      <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
        <h2 className="text-sm font-semibold text-slate-900">Görünüm</h2>
        <p className="mt-0.5 text-sm text-slate-500">Seçiminiz bu tarayıcıda hatırlanır. Yazdırılan belgeler her zaman beyaz zeminle çıkar.</p>
        <TemaSecimi />
      </div>

      <MobilUygulamaAyari />

      <CariTurleriAyari />

      <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
        <h2 className="text-sm font-semibold text-slate-900">Çalışma yılları</h2>
        {ozet.length ? (
          <div className="tablo-kaydir mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-slate-500">
                <tr>
                  <th className="py-1.5 pr-3">Yıl</th>
                  <th className="py-1.5 pr-3 text-right">Cari kartı</th>
                  <th className="py-1.5 pr-3 text-right">Hareket</th>
                  <th className="py-1.5 pr-3 text-right">Fatura</th>
                  <th className="py-1.5 pr-3 text-right">Çek</th>
                  <th className="py-1.5 text-right">Stok kartı</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {ozet.map((o) => {
                  const sayi = (n: number) => (o.yuklu ? n.toLocaleString('tr-TR') : '—');
                  return (
                    <tr key={o.yil}>
                      <td className="py-1.5 pr-3 font-medium text-slate-800">{o.yil}</td>
                      <td className="py-1.5 pr-3 text-right">{sayi(o.cari)}</td>
                      <td className="py-1.5 pr-3 text-right">{sayi(o.hareket)}</td>
                      <td className="py-1.5 pr-3 text-right">{sayi(o.fatura)}</td>
                      <td className="py-1.5 pr-3 text-right">{sayi(o.cek)}</td>
                      <td className="py-1.5 text-right">{sayi(o.stok)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-2 text-sm text-slate-500">Henüz çalışma yılı yok.</p>
        )}
        {eksikYillar.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>"—" olan yıllar bu cihazda açılmadı; verileri yalnızca o yıl seçilince indirilir.</span>
            <Button variant="secondary" className="px-2.5! py-1! text-xs" disabled={yukleniyor} onClick={() => void digerYillariYukle()}>
              {yukleniyor ? 'Yükleniyor…' : 'Özetlerini yükle'}
            </Button>
          </div>
        )}
      </div>

      {sonuc && <p className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">{sonuc}</p>}
      {hata && <p className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{hata}</p>}

      {yonetici && (
        <div className="rounded-2xl border border-rose-200 bg-white p-4 sm:p-5">
          <h2 className="text-sm font-semibold text-rose-700">Tehlikeli bölge</h2>
          <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-sm text-slate-600">
              <p className="font-medium text-slate-900">Yıl verilerini sıfırla</p>
              <p className="mt-0.5">
                Açık firmanın (<b>{firmaAd}</b>) seçtiğiniz çalışma yıllarındaki cari, kasa, banka, çek, stok, fatura kayıtları ve kartlar silinir;
                o yıllar boş başlar. Seçmediğiniz yıllar, diğer firmalar, kullanıcılar ve giriş bilgileri silinmez.
              </p>
            </div>
            <Button variant="danger" className="shrink-0" onClick={sifirlamayiAc} disabled={!yillar.length}>
              Verileri sıfırla
            </Button>
          </div>
        </div>
      )}

      <Modal
        open={acik}
        onClose={kapat}
        title="Yıl verilerini sıfırla"
        subtitle="Bu işlem seçilen yılların verilerini tüm cihazlarda siler"
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={kapat}>
              Vazgeç
            </Button>
            <Button variant="danger" disabled={!anladim || !secilen.length || secilenEksik.length > 0 || onay.trim().toLocaleUpperCase('tr-TR') !== ONAY_METNI} onClick={() => void sifirla()}>
              Kalıcı olarak sıfırla
            </Button>
          </div>
        }
      >
        <div className="space-y-3 text-sm text-slate-700">
          <div>
            <p className="mb-1.5 text-xs font-medium text-slate-600">Sıfırlanacak çalışma yılları</p>
            <div className="flex flex-wrap gap-2">
              {yillar.map((y) => (
                <label
                  key={y}
                  className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-1.5 tabular-nums ${secilen.includes(y) ? 'border-rose-300 bg-rose-50 text-rose-800' : 'border-slate-200 bg-white'}`}
                >
                  <input type="checkbox" className="size-4 accent-rose-600" checked={secilen.includes(y)} onChange={(e) => void yilSecimi(y, e.target.checked)} />
                  {y}
                  {y === acikYil && <span className="text-xs text-slate-500">(açık)</span>}
                </label>
              ))}
            </div>
          </div>
          <p>
            <b>{firmaAd}</b> firmasının seçilen yıllardaki kayıtlarının hepsi silinecek (diğer yıllar ve firmalar etkilenmez):
          </p>
          <ul className="list-disc space-y-1 pl-5">
            {!secilen.length && <li className="list-none text-slate-500">Yıl seçilmedi.</li>}
            {secilenEksik.length > 0 && <li className="list-none text-slate-500">{secilenEksik.join(', ')} verileri yükleniyor…</li>}
            {ozet.filter((o) => o.yuklu && secilen.includes(o.yil)).map((o) => (
              <li key={o.yil}>
                <b>{o.yil}</b>: {o.cari.toLocaleString('tr-TR')} cari kartı, {o.hareket.toLocaleString('tr-TR')} hareket, {o.fatura.toLocaleString('tr-TR')} fatura,{' '}
                {o.cek.toLocaleString('tr-TR')} çek, {o.stok.toLocaleString('tr-TR')} stok kartı
              </li>
            ))}
          </ul>
          <p className="text-slate-500">
            Kullanıcılar, şifreler ve yüklenen belge dosyaları silinmez.
            {BULUT_MODU && ' Bulutta sıfırlamadan önceki halin bir kopyası yönetici geçmişinde saklanır.'}
          </p>
          <label className="flex items-start gap-2">
            <input type="checkbox" className="mt-0.5 size-4 accent-rose-600" checked={anladim} onChange={(e) => setAnladim(e.target.checked)} />
            <span>Seçilen yılların tüm verilerinin silineceğini anladım.</span>
          </label>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-600">
              Onaylamak için <b>{ONAY_METNI}</b> yazın
            </label>
            <input value={onay} onChange={(e) => setOnay(e.target.value)} className={inputClass} autoComplete="off" />
          </div>
        </div>
      </Modal>
    </div>
  );
}
