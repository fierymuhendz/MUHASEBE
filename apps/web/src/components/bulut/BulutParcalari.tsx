/**
 * Bulut modunun arayüz parçaları: yükleme/ilk aktarma kapısı, kayıt durumu rozeti, uyarılar ve
 * Hesabım sayfasındaki "tarayıcıdaki verileri buluta aktar" kartı.
 */
import { Yukleniyor } from '@/components/Yukleniyor';
import { useEffect, useState, type ReactNode } from 'react';
import { Button } from '@/components/form';
import { useAuth } from '@/auth/AuthContext';
import { bildir } from '@/components/islem/Bildirim';
import { useBulut, yerelDonemler, type BulutBaglami } from '@/data/cariStore';
import { aktarmaHazirla, veriDoluMu, type AktarmaSonucu } from '@/data/bulutAktarma';
import { yerelKayitHatasiDinle } from '@/data/kalicilik';

function TamEkran({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh place-items-center bg-slate-50 p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        {/* Router dışında çizildiği için Link içeren Brand kullanılamaz; aynı görünüm düz metinle. */}
        <div className="mb-5 flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-violet-500 font-bold text-white shadow-md shadow-brand-600/30">
            M
          </span>
          <span className="text-lg font-semibold tracking-tight text-slate-900">Muhasebe</span>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Aktarma: yılları buluta yazar. Tarayıcıdaki veri olduğu gibi kalır. */
async function aktar(bulut: BulutBaglami, ilerleme: (m: string) => void): Promise<AktarmaSonucu | null> {
  const yerel = yerelDonemler();
  if (!yerel) return null;
  const { yillar, sonuc } = await aktarmaHazirla(yerel, ilerleme);
  for (const [y, veri] of Object.entries(yillar)) bulut.yilYaz(y, veri);
  return sonuc;
}

function sonucMetni(s: AktarmaSonucu) {
  return `${s.yillar} çalışma yılı ve ${s.belge} belge buluta aktarıldı.${s.eksikBelge ? ` ${s.eksikBelge} belgenin dosyası bu tarayıcıda bulunamadı.` : ''}`;
}

/**
 * Oturum açıkken bulut verisi gelene kadar bekletir. Bulut boşsa: bu tarayıcıda eski veri varsa aktarmayı
 * sorar, yoksa boş bir çalışma yılıyla başlar.
 */
export function BulutKapisi({ children }: { children: ReactNode }) {
  const bulut = useBulut();
  const { cikis } = useAuth();
  const [isleniyor, setIsleniyor] = useState<string | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const yerelVar = bulut?.bulutBos ? veriDoluMu(yerelDonemler()) : false;

  useEffect(() => {
    if (bulut?.durum.asama === 'hazir' && bulut.bulutBos && !yerelVar) bulut.bosBasla();
  }, [bulut, yerelVar]);

  if (!bulut) return <>{children}</>;
  const { durum } = bulut;
  if (durum.asama === 'yukleniyor' || durum.asama === 'bekliyor') {
    return (
      <TamEkran>
        <Yukleniyor metin={durum.bilgi ?? 'Veriler buluttan yükleniyor…'} className="p-0" />
      </TamEkran>
    );
  }
  if (durum.asama === 'hata') {
    return (
      <TamEkran>
        <p role="alert" className="text-sm text-rose-700">
          {durum.hata}
        </p>
        <div className="mt-5 flex gap-2">
          <Button onClick={() => location.reload()}>Tekrar dene</Button>
          <Button variant="secondary" onClick={() => void cikis()}>
            Çıkış yap
          </Button>
        </div>
      </TamEkran>
    );
  }
  if (bulut.bulutBos && yerelVar) {
    const basla = async () => {
      setHata(null);
      try {
        await aktar(bulut, setIsleniyor);
      } catch (e) {
        setHata(e instanceof Error ? e.message : 'Aktarma yapılamadı');
        setIsleniyor(null);
      }
    };
    return (
      <TamEkran>
        <h1 className="text-lg font-semibold text-slate-900">Verilerinizi buluta aktaralım</h1>
        <p className="mt-2 text-sm text-slate-600">
          Bu tarayıcıda daha önce girdiğiniz kayıtlar var. Aktardığınızda tüm kayıtlarınız ve belgeleriniz buluta kopyalanır;
          bundan sonra her cihazda aynı verileri görürsünüz. Bu tarayıcıdaki kayıtlar silinmez.
        </p>
        {hata && (
          <p role="alert" className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
            {hata}
          </p>
        )}
        <div className="mt-5 flex flex-wrap gap-2">
          <Button onClick={() => void basla()} disabled={!!isleniyor}>
            {isleniyor ?? 'Buluta aktar'}
          </Button>
          <Button variant="secondary" disabled={!!isleniyor} onClick={() => bulut.bosBasla()}>
            Aktarmadan boş başla
          </Button>
        </div>
        <p className="mt-3 text-xs text-slate-400">Boş başlasanız da aktarmayı daha sonra Hesabım sayfasından yapabilirsiniz.</p>
      </TamEkran>
    );
  }
  if (bulut.bulutBos) {
    return (
      <TamEkran>
        <p className="text-sm text-slate-600">Hazırlanıyor…</p>
      </TamEkran>
    );
  }
  return <>{children}</>;
}

/**
 * Seçili çalışma yılının verisi gelene kadar bekletir (bulutta yıllar ayrı ayrı, seçilince yüklenir).
 * Yükleme hata verirse yıl seçimine dönülebilir.
 */
export function YilYuklemeKapisi({ yil, yuklu, hata, onYilSec, children }: { yil: number; yuklu: boolean; hata: string | null; onYilSec: () => void; children: ReactNode }) {
  const { cikis } = useAuth();
  if (hata) {
    return (
      <TamEkran>
        <p role="alert" className="text-sm text-rose-700">
          {yil} yılının verileri yüklenemedi: {hata}
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button onClick={() => location.reload()}>Tekrar dene</Button>
          <Button variant="secondary" onClick={onYilSec}>
            Başka yıl seç
          </Button>
          <Button variant="secondary" onClick={() => void cikis()}>
            Çıkış yap
          </Button>
        </div>
      </TamEkran>
    );
  }
  if (!yuklu) {
    return (
      <TamEkran>
        <Yukleniyor metin={`${yil} yılının verileri yükleniyor…`} className="p-0" />
      </TamEkran>
    );
  }
  return <>{children}</>;
}

/** Üst çubukta kayıt durumu. */
export function BulutDurumu() {
  const bulut = useBulut();
  if (!bulut) return null;
  const { durum } = bulut;
  const [cls, metin] = durum.baglantiYok
    ? ['bg-rose-50 text-rose-700', 'Bağlantı yok, kaydedilmeyi bekliyor']
    : durum.kaydediliyor
      ? ['bg-amber-50 text-amber-700', 'Kaydediliyor…']
      : ['bg-emerald-50 text-emerald-700', 'Bulutta kayıtlı'];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${cls}`}>
      <span className="size-1.5 rounded-full bg-current" />
      {metin}
    </span>
  );
}

/** Mobil menünün altında: bulut durumu + "Şimdi eşitle" (telefonda üst çubukta durum rozeti yok). */
export function BulutEsitle({ className = '' }: { className?: string }) {
  const bulut = useBulut();
  if (!bulut) return null;
  return (
    <div className={`flex items-center justify-between gap-2 ${className}`}>
      <BulutDurumu />
      <button
        type="button"
        onClick={() =>
          bulut.esitle().then(
            () => bildir('Veriler güncel'),
            (e: unknown) => bildir(e instanceof Error ? e.message : 'Eşitlenemedi.', { tur: 'hata' }),
          )
        }
        className="rounded-xl px-3 py-2 text-sm font-medium text-brand-700 hover:bg-brand-50"
      >
        Şimdi eşitle
      </button>
    </div>
  );
}

/** Tarayıcıda (bulutsuz) çalışırken veri kaydedilemezse (depolama dolu) gösterilen uyarı. */
function YerelKayitUyarisi({ className }: { className: string }) {
  const [hata, setHata] = useState<string | null>(null);
  useEffect(() => yerelKayitHatasiDinle(setHata), []);
  if (!hata) return null;
  return (
    <div role="alert" className={`rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800 print:hidden ${className}`}>
      {hata}
    </div>
  );
}

/** Sayfa üstünde önemli bulut uyarıları; kaydedilmemiş değişiklik varken sayfadan çıkışta uyarır. */
export function BulutUyarilari({ className = '' }: { className?: string }) {
  return (
    <>
      <YerelKayitUyarisi className={className} />
      <BulutDurumUyarilari className={className} />
    </>
  );
}

function BulutDurumUyarilari({ className = '' }: { className?: string }) {
  const bulut = useBulut();
  const bekliyor = !!bulut && bulut.durum.kaydediliyor;
  useEffect(() => {
    if (!bekliyor) return;
    const f = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', f);
    return () => window.removeEventListener('beforeunload', f);
  }, [bekliyor]);
  if (!bulut) return null;
  const { durum } = bulut;
  return (
    <>
      {durum.yeniSurum && (
        <div role="alert" className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800 print:hidden ${className}`}>
          <span>Uygulamanın yeni sürümü yayınlandı. Kayıt yapabilmek için sayfayı yenileyin.</span>
          <button type="button" className="font-medium underline underline-offset-2" onClick={() => location.reload()}>
            Yenile
          </button>
        </div>
      )}
      {durum.baglantiYok && (
        <div role="status" className={`rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800 print:hidden ${className}`}>
          Değişiklikler buluta kaydedilemedi; bu cihazda tutuluyor ve otomatik olarak tekrar deneniyor. Kayıt bitene kadar bu sekmeyi kapatmayın ve sayfayı yenilemeyin.
          {durum.kayitHatasi && !/fetch|network|internet/i.test(durum.kayitHatasi) && <span className="mt-1 block text-xs opacity-80">Sunucu yanıtı: {durum.kayitHatasi}</span>}
        </div>
      )}
      {durum.uyari && (
        <div role="status" className={`rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800 print:hidden ${className}`}>
          {durum.uyari}
        </div>
      )}
    </>
  );
}

/** Hesabım: bu tarayıcıdaki eski (bulut öncesi) verileri buluta aktarma. Yalnızca yönetici. */
export function BulutAktarmaKarti() {
  const bulut = useBulut();
  const { kullanici } = useAuth();
  const [onay, setOnay] = useState(false);
  const [isleniyor, setIsleniyor] = useState<string | null>(null);
  const [mesaj, setMesaj] = useState<{ tur: 'ok' | 'hata'; metin: string } | null>(null);
  if (!bulut || kullanici?.rol !== 'admin') return null;
  const yerel = yerelDonemler();
  if (!veriDoluMu(yerel)) return null;
  const yillar = Object.keys(yerel!.yillar).sort().join(', ');
  const calistir = async () => {
    setMesaj(null);
    try {
      const s = await aktar(bulut, setIsleniyor);
      setMesaj(s ? { tur: 'ok', metin: sonucMetni(s) } : { tur: 'hata', metin: 'Bu tarayıcıda aktarılacak veri yok.' });
      setOnay(false);
    } catch (e) {
      setMesaj({ tur: 'hata', metin: e instanceof Error ? e.message : 'Aktarma yapılamadı' });
    } finally {
      setIsleniyor(null);
    }
  };
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-5">
      <h2 className="text-sm font-semibold text-slate-900">Bu tarayıcıdaki eski verileri buluta aktar</h2>
      <p className="mt-1 text-sm text-slate-600">
        Bu tarayıcıda bulut öncesinden kalma kayıtlar var ({yillar}). Aktarırsanız buluttaki aynı yılların verisi bu tarayıcıdakiyle
        <b> değiştirilir</b> (buluttaki önceki hal geçmiş kayıtlarında saklanır). Tarayıcıdaki veri silinmez.
      </p>
      {mesaj && (
        <p className={`mt-3 rounded-xl border px-3 py-2 text-sm ${mesaj.tur === 'ok' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-rose-200 bg-rose-50 text-rose-700'}`}>
          {mesaj.metin}
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {onay ? (
          <>
            <Button variant="danger" disabled={!!isleniyor} onClick={() => void calistir()}>
              {isleniyor ?? 'Evet, buluttakinin yerine yaz'}
            </Button>
            <Button variant="ghost" disabled={!!isleniyor} onClick={() => setOnay(false)}>
              Vazgeç
            </Button>
          </>
        ) : (
          <Button variant="secondary" onClick={() => setOnay(true)}>
            Buluta aktar
          </Button>
        )}
      </div>
    </section>
  );
}
