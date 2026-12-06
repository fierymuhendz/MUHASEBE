import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { STOK_TDHP, STOK_TUR_ETIKET, formatMiktar, formatMoney } from '@muhasebe/shared';
import { Button } from '@/components/form';
import { ArrowLeftIcon, BoxIcon, CheckIcon, PencilIcon, SwapIcon } from '@/components/icons';
import { SilDugmesi } from '@/components/silme/SilmeProvider';
import { useCariStore } from '@/data/cariStore';
import { NotFoundPage } from '../NotFoundPage';
import { cariAdi, trCompare } from '../cari/cariUi';
import { StokDuzeltmeModal } from './forms/StokDuzeltmeModal';
import { StokFormModal } from './forms/StokFormModal';
import { StokHareketTablosu } from './StokHareketTablosu';
import { StokTurBadge } from './stokUi';

export function StokKartPage() {
  const { id = '' } = useParams();
  const store = useCariStore();
  const navigate = useNavigate();
  const stok = store.stokById(id);
  const [duzenle, setDuzenle] = useState(false);
  const [duzeltme, setDuzeltme] = useState(false);
  const [cariId, setCariId] = useState('');
  const [bildirim, setBildirim] = useState<string | null>(null);

  useEffect(() => {
    if (!bildirim) return;
    const t = setTimeout(() => setBildirim(null), 3500);
    return () => clearTimeout(t);
  }, [bildirim]);

  const { satirlar, ozet } = store.stokHesabi(id);
  const cariler = useMemo(() => {
    const ids = new Set(satirlar.map((h) => h.cariId).filter(Boolean) as string[]);
    return store.cariler.filter((c) => ids.has(c.id)).sort((a, b) => trCompare(cariAdi(a), cariAdi(b)));
  }, [satirlar, store.cariler]);

  if (!stok) return <NotFoundPage />;

  const hizmet = stok.tur === 'hizmet';
  const kritik = store.stokKritik(stok.id);
  const gorunen = (cariId ? satirlar.filter((h) => h.cariId === cariId) : satirlar).slice().reverse();
  const kdvDahil = (k: number) => k + Math.round((k * stok.kdvOrani) / 100);

  return (
    <div className="mx-auto max-w-7xl">
      <Link to="/stok" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-900">
        <ArrowLeftIcon className="size-4" />
        Stok kartları
      </Link>

      <header className="mb-5 flex flex-wrap items-start gap-4">
        <span className={`grid size-14 shrink-0 place-items-center rounded-2xl text-white shadow-sm ${kritik ? 'bg-gradient-to-br from-amber-400 to-orange-500' : 'bg-gradient-to-br from-lime-400 to-green-600'}`}>
          <BoxIcon className="size-7" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold text-slate-900">{stok.ad}</h1>
            <StokTurBadge tur={stok.tur} />
            {kritik && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700">Kritik seviyenin altında</span>}
          </div>
          <p className="mt-1 text-sm text-slate-500">
            <span className="font-mono">{stok.kod}</span>
            {stok.grup && <> · {stok.grup}</>}
            {stok.barkod && <> · Barkod <span className="font-mono">{stok.barkod}</span></>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <SilDugmesi hedef={{ tur: 'stok', id: stok.id }} etiket="Kartı sil" onSilindi={() => navigate('/stok')} />
          <Button variant="secondary" onClick={() => setDuzenle(true)}>
            <PencilIcon className="size-4" />
            Düzenle
          </Button>
          {!hizmet && (
            <Button onClick={() => setDuzeltme(true)}>
              <SwapIcon className="size-4" />
              Stok düzeltme
            </Button>
          )}
        </div>
      </header>

      {!hizmet ? (
        <section aria-label="Miktar ve tutar özeti" className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi label="Giriş miktarı" value={`${formatMiktar(ozet.girisMiktar)} ${stok.birim}`} tone="text-emerald-700" />
          <Kpi label="Çıkış miktarı" value={`${formatMiktar(ozet.cikisMiktar)} ${stok.birim}`} tone="text-rose-700" />
          <Kpi
            label="Kalan miktar"
            value={`${formatMiktar(ozet.kalan)} ${stok.birim}`}
            tone={kritik ? 'text-amber-600' : 'text-slate-900'}
            hint={stok.kritikSeviye != null ? `Kritik seviye ${formatMiktar(stok.kritikSeviye)}` : undefined}
          />
          <Kpi label="Stok değeri (maliyet)" value={formatMoney(ozet.deger)} hint={`Ort. maliyet ${formatMoney(ozet.ortalamaMaliyet)} / ${stok.birim}`} />
          <Kpi label="Net alış tutarı" value={formatMoney(ozet.alisTutari - ozet.alisIadeTutari)} hint={ozet.alisIadeTutari ? `İade ${formatMoney(ozet.alisIadeTutari)}` : 'KDV hariç'} />
          <Kpi label="Net satış tutarı" value={formatMoney(ozet.satisTutari - ozet.satisIadeTutari)} hint={ozet.satisIadeTutari ? `İade ${formatMoney(ozet.satisIadeTutari)}` : 'KDV hariç'} />
          <Kpi label="Satılan malın maliyeti" value={formatMoney(ozet.satilanMaliyet)} />
          <Kpi label="Brüt kâr" value={formatMoney(ozet.brutKar)} tone={ozet.brutKar >= 0 ? 'text-emerald-700' : 'text-rose-700'} />
        </section>
      ) : (
        <p className="mb-5 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">Hizmet kartıdır: faturalarda satır olarak seçilir, stok miktarı ve değeri tutulmaz.</p>
      )}

      <div className="grid gap-5 2xl:grid-cols-[18rem_1fr]">
        <aside className="order-last h-fit rounded-2xl 2xl:order-none border border-slate-200/80 bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-sm font-semibold text-slate-900">Kart bilgileri</h2>
          <dl className="grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2 2xl:grid-cols-1">
            <Bilgi l="Tür" v={STOK_TUR_ETIKET[stok.tur]} />
            <Bilgi l="Muhasebe hesabı" v={STOK_TDHP[stok.tur] ?? '— (gelir/gider)'} />
            <Bilgi l="Birim" v={stok.birim} />
            <Bilgi l="KDV oranı" v={`%${stok.kdvOrani}`} />
            <Bilgi l="Alış fiyatı" v={stok.alisFiyati ? formatMoney(stok.alisFiyati) : '—'} />
            <Bilgi l="Satış fiyatı" v={formatMoney(stok.satisFiyati)} />
            <Bilgi l="Satış (KDV dahil)" v={formatMoney(kdvDahil(stok.satisFiyati))} />
            {stok.aciklama && <Bilgi l="Açıklama" v={stok.aciklama} />}
          </dl>
        </aside>

        <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Stok hareketleri <span className="font-normal text-slate-400">({gorunen.length})</span>
            </h2>
            {cariler.length > 0 && (
              <select aria-label="Cariye göre filtrele" className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm" value={cariId} onChange={(e) => setCariId(e.target.value)}>
                <option value="">Tüm cariler</option>
                {cariler.map((c) => (
                  <option key={c.id} value={c.id}>
                    {cariAdi(c)}
                  </option>
                ))}
              </select>
            )}
          </div>
          {gorunen.length === 0 ? (
            <p className="px-4 py-12 text-center text-sm text-slate-500">{hizmet ? 'Hizmet kartlarında stok hareketi oluşmaz.' : 'Henüz hareket yok. Faturada bu stoku seçtiğinizde hareketler burada görünür.'}</p>
          ) : (
            <StokHareketTablosu satirlar={gorunen} stokSutunu={false} kalanSutunu />
          )}
          {cariId && <p className="border-t border-slate-100 px-4 py-2 text-xs text-slate-400">Kalan ve stok değeri sütunları tüm hareketlere göre yürüyen değerdir.</p>}
        </section>
      </div>

      <StokFormModal open={duzenle} stok={stok} onClose={() => setDuzenle(false)} onSaved={() => setBildirim('Stok kartı güncellendi')} />
      {duzeltme && (
        <StokDuzeltmeModal
          stok={stok}
          onClose={() => setDuzeltme(false)}
          onSaved={(m) => {
            setDuzeltme(false);
            setBildirim(m);
          }}
        />
      )}

      {bildirim && (
        <div role="status" className="login-enter fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] left-1/2 lg:bottom-5 z-[60] flex -translate-x-1/2 items-center gap-2 rounded-full bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-xl">
          <span className="grid size-5 place-items-center rounded-full bg-emerald-500">
            <CheckIcon className="size-3.5" />
          </span>
          {bildirim}
        </div>
      )}
    </div>
  );
}

function Kpi({ label, value, tone = 'text-slate-900', hint }: { label: string; value: ReactNode; tone?: string; hint?: string }) {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white px-4 py-3 shadow-sm">
      <p className="text-xs font-medium text-slate-500 sm:text-xs">{label}</p>
      <p className={`truncate text-[15px] font-semibold tabular-nums sm:text-lg ${tone}`}>{value}</p>
      {hint && <p className="truncate text-xs text-slate-400">{hint}</p>}
    </div>
  );
}

function Bilgi({ l, v }: { l: string; v: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-slate-500">{l}</dt>
      <dd className="text-right font-medium text-slate-900">{v}</dd>
    </div>
  );
}
