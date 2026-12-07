/*
 * Ana ekrana ekleme ve bildirim ayarları: Ayarlar'daki "Mobil uygulama" kartı ve ana ekrandaki kısa öneri.
 */
import { useState } from 'react';
import { Button } from '@/components/form';
import { BellIcon, CheckIcon, SmartphoneIcon, CloseIcon, PlusSquareIcon, ShareIcon } from '@/components/icons';
import { bildirimleriAc, bildirimleriKapat, useBildirimDurumu } from '@/lib/bildirim';
import { iosMu, tamEkranMi, useYeniSurum, useYukleme } from '@/lib/pwa';
import { BULUT_MODU } from '@/lib/supabase';

/** iPhone/iPad Safari'de ana ekrana ekleme adımları. */
function IosAdimlari() {
  return (
    <ol className="mt-2 space-y-1.5 text-sm text-slate-600">
      <li className="flex items-center gap-2">
        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">1</span>
        Tarayıcıda <ShareIcon className="size-4 text-brand-600" /> <b className="font-medium text-slate-800">Paylaş</b> düğmesine dokunun (Safari'de altta ya da ••• menüsünde).
      </li>
      <li className="flex items-center gap-2">
        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">2</span>
        <PlusSquareIcon className="size-4 text-slate-700" /> <b className="font-medium text-slate-800">Ana Ekrana Ekle</b>'yi seçin, sonra <b className="font-medium text-slate-800">Ekle</b>'ye dokunun.
      </li>
    </ol>
  );
}

function YuklemeSatiri() {
  const { durum, yukle } = useYukleme();
  return (
    <div className="flex items-start gap-3 rounded-xl border border-slate-200 p-3">
      <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-600">
        <SmartphoneIcon className="size-4.5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-slate-900">Ana ekrana ekle</p>
        {durum === 'yuklu' ? (
          <p className="mt-0.5 flex items-center gap-1.5 text-sm text-emerald-700">
            <CheckIcon className="size-4" /> Uygulama olarak açık
          </p>
        ) : durum === 'ios' ? (
          <>
            <p className="text-xs text-slate-500">Simgesiyle ana ekranda durur, tarayıcı çubuğu olmadan tam ekran açılır.</p>
            <IosAdimlari />
          </>
        ) : (
          <p className="text-xs text-slate-500">
            Simgesiyle ana ekranda durur, tarayıcı çubuğu olmadan tam ekran açılır.
            {durum === 'elle' && ' Tarayıcı menüsünden "Ana ekrana ekle" ya da "Uygulamayı yükle"yi seçin.'}
          </p>
        )}
      </div>
      {durum === 'yuklenebilir' && (
        <Button type="button" onClick={() => void yukle()} className="shrink-0">
          Yükle
        </Button>
      )}
    </div>
  );
}

function BildirimSatiri() {
  const durum = useBildirimDurumu();
  const [bekle, setBekle] = useState(false);
  const iosTarayici = iosMu() && !tamEkranMi();
  return (
    <div className="flex items-start gap-3 rounded-xl border border-slate-200 p-3">
      <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-600">
        <BellIcon className="size-4.5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-slate-900">Vade bildirimleri</p>
        <p className="text-xs text-slate-500">
          Uygulamayı açtığınızda, vadesi gelen tahsilat ve ödemeler ile 3 gün içinde vadesi gelen çekler için günde bir hatırlatma;
          uygulama simgesinde bekleyen sayısı.
        </p>
        {durum === 'engelli' && (
          <p className="mt-1 text-xs text-amber-700">Bildirim izni tarayıcı/telefon ayarlarında kapalı. Açmak için oradan bu siteye izin verin.</p>
        )}
        {durum === 'yok' && (
          <p className="mt-1 text-xs text-amber-700">
            {iosTarayici ? "iPhone'da bildirimler için önce uygulamayı ana ekrana ekleyip oradan açın." : 'Bu tarayıcı bildirimleri desteklemiyor.'}
          </p>
        )}
      </div>
      {durum === 'acik' ? (
        <Button type="button" variant="secondary" onClick={bildirimleriKapat} className="shrink-0">
          Kapat
        </Button>
      ) : durum === 'kapali' ? (
        <Button
          type="button"
          disabled={bekle}
          onClick={async () => {
            setBekle(true);
            await bildirimleriAc();
            setBekle(false);
          }}
          className="shrink-0"
        >
          Aç
        </Button>
      ) : null}
    </div>
  );
}

/**
 * Veriler nerede: bulutta ise ana ekran uygulaması aynı verileri görür. Bulutsuz demoda iPhone/iPad ana ekran
 * uygulaması Safari'den ayrı depolama kullanır (tarayıcıdaki veriler orada görünmez); Android'de ortaktır.
 */
function VeriNotu() {
  if (BULUT_MODU) {
    return <p className="mt-1 text-xs text-slate-500">Veriler bulutta: uygulamada da aynı veriler görünür, ilk açılışta yeniden giriş yapmanız yeterli.</p>;
  }
  if (!iosMu()) return null;
  return (
    <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
      iPhone/iPad'de ana ekran uygulaması bu tarayıcıdaki verileri görmez (ayrı depolama). Veriler bu sitede tarayıcıda tutulduğu için
      ekledikten sonra uygulama boş açılır; mevcut verileriniz Safari'de kalır, silinmez.
    </p>
  );
}

/** Sayfa açıkken yeni sürüm yayınlandıysa: "Yenile" önerisi (kendiliğinden yenilemez, açık işlem kaybolmasın). */
export function YeniSurumUyarisi() {
  const yeni = useYeniSurum();
  const [gizli, setGizli] = useState(false);
  if (!yeni || gizli) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-3 top-[calc(0.75rem+env(safe-area-inset-top))] z-(--z-uyari) mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-slate-900 py-2.5 pr-2 pl-4 text-sm text-white shadow-xl print:hidden"
    >
      <span className="min-w-0 flex-1">Uygulamanın yeni sürümü hazır.</span>
      <button type="button" onClick={() => location.reload()} className="shrink-0 rounded-xl bg-white px-3 py-1.5 font-medium text-slate-900">
        Yenile
      </button>
      <button type="button" onClick={() => setGizli(true)} aria-label="Sonra" className="dokunma-serbest dokunma-genis grid size-8 shrink-0 place-items-center rounded-xl text-slate-400 hover:text-white">
        <CloseIcon className="size-4" />
      </button>
    </div>
  );
}

/** Ayarlar → "Mobil uygulama" kartı. */
export function MobilUygulamaAyari() {
  return (
    <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <h2 className="text-sm font-semibold text-slate-900">Mobil uygulama</h2>
      <p className="mt-0.5 text-sm text-slate-500">Telefonunuzda gerçek bir uygulama gibi kullanın.</p>
      <VeriNotu />
      <div className="mt-3 grid gap-3">
        <YuklemeSatiri />
        <BildirimSatiri />
      </div>
    </div>
  );
}

const GIZLE = 'muhasebe.pwa.oneriGizli';

/** Ana ekranda, telefonda ve uygulama henüz eklenmemişken çıkan kısa öneri (kapatılınca bir daha çıkmaz). */
export function YuklemeOnerisi({ className = '' }: { className?: string }) {
  const { durum, yukle } = useYukleme();
  const [gizli, setGizli] = useState(() => {
    try {
      return localStorage.getItem(GIZLE) === '1';
    } catch {
      return true;
    }
  });
  const [adimlar, setAdimlar] = useState(false);
  const telefon = typeof window !== 'undefined' && matchMedia('(pointer: coarse)').matches;
  if (gizli || durum === 'yuklu' || !telefon || durum === 'elle' || (durum === 'ios' && !BULUT_MODU)) return null;
  const kapat = () => {
    try {
      localStorage.setItem(GIZLE, '1');
    } catch {
      /* özel kipte yazılamayabilir */
    }
    setGizli(true);
  };
  return (
    <div className={`rounded-2xl border border-brand-100 bg-brand-50/60 p-3.5 ${className}`}>
      <div className="flex items-center gap-3">
        <img src={`${import.meta.env.BASE_URL}icons/icon-192.png`} alt="" className="size-11 shrink-0 rounded-xl shadow-sm" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-900">Muhasebe'yi ana ekrana ekleyin</p>
          <p className="text-xs text-slate-600">Tam ekran açılır, vade bildirimleri gelir.</p>
        </div>
        {durum === 'yuklenebilir' ? (
          <Button type="button" onClick={() => void yukle()} className="shrink-0">
            Ekle
          </Button>
        ) : (
          <Button type="button" variant="secondary" onClick={() => setAdimlar((a) => !a)} className="shrink-0" aria-expanded={adimlar}>
            Nasıl?
          </Button>
        )}
        <button type="button" onClick={kapat} aria-label="Öneriyi kapat" className="dokunma-serbest dokunma-genis -mr-1 grid size-9 shrink-0 place-items-center rounded-xl text-slate-400 hover:bg-white/70 hover:text-slate-600">
          <CloseIcon className="size-4" />
        </button>
      </div>
      {adimlar && durum === 'ios' && <IosAdimlari />}
    </div>
  );
}
