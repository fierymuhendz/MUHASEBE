/**
 * Sağ tık (masaüstü) / uzun basma (mobil) bağlam menüsü ile silme.
 *
 * Kullanım: satıra `{...silme.hedef({ tur: 'islem', islemId })}` yayın. Sağ tıklayınca (mobilde ~0,5 sn basılı
 * tutunca) "Sil" menüsü açılır. Silme penceresi önce neyin birlikte silineceğini gösterir, açıklama ister,
 * ardından ayrıca onay alır. Silinen kayıtlar "Son Silinenler" sayfasından geri yüklenebilir.
 */
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type HTMLAttributes, type KeyboardEvent as TusOlayi, type ReactNode, type TouchEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { formatMoney, type SilmeHedefi } from '@muhasebe/shared';
import { useCariStore } from '@/data/cariStore';
import { useAuth } from '@/auth/AuthContext';
import { Modal } from '@/components/Modal';
import { Button, Field, bugunISO, inputClass } from '@/components/form';
import { OdemeIsaretModal } from '@/components/vade/OdemeIsaretModal';
import { CheckIcon, ChevronRightIcon, CloseIcon, DotsIcon, EyeIcon, PaperclipIcon, PencilIcon, PlusIcon, TrashIcon } from '@/components/icons';
import { BelgePenceresi, type BelgeKipi } from '@/components/belge/BelgePenceresi';
import { DuzenlePenceresi, type Ekran } from './DuzenlePenceresi';
import { CariFormModal } from '@/pages/cari/forms/CariFormModal';
import { cariAdi } from '@/pages/cari/cariUi';

interface SilmeSecenek {
  /** Silme tamamlanınca (ör. detay sayfasından listeye dönmek için). */
  onSilindi?: () => void;
  /** Düzenleme kaydedilince (faturada güncel fatura ile). */
  onDuzenlendi?: () => void;
}

interface SilmeCtx {
  /** Satıra yayılacak sağ tık / uzun basma olayları. */
  hedef(h: SilmeHedefi, secenek?: SilmeSecenek): HTMLAttributes<HTMLElement> & { 'data-silinebilir': '' };
  /** Silme penceresini doğrudan açar (ör. "Sil" düğmesi). */
  silmeyiAc(h: SilmeHedefi, secenek?: SilmeSecenek): void;
  /** Kaydın düzenleme formunu doğrudan açar (ör. "Düzenle" düğmesi). */
  duzenlemeyiAc(h: SilmeHedefi, secenek?: SilmeSecenek): void;
  /** İşlemin belge penceresini açar (ekle / görüntüle / sil). */
  belgeleriAc(islemId: string, kip?: BelgeKipi): void;
  /** Vade takibi: faturanın "Ödendi işaretle" penceresini açar (yalnızca takip işareti). */
  odemeyiAc(faturaId: string): void;
  /** İşlem menüsünü verilen noktada açar (satırdaki ⋯ düğmesi). */
  menuyuAc(h: SilmeHedefi, x: number, y: number, secenek?: SilmeSecenek): void;
}

const Ctx = createContext<SilmeCtx | null>(null);
/** islemId -> belge sayısı. Tüm satırlar tek haritayı okur (satır başına depo aboneliği yok). */
const BelgeSayimCtx = createContext<ReadonlyMap<string, number>>(new Map());

export function useSilme(): SilmeCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSilme, SilmeProvider içinde kullanılmalı.');
  return v;
}

const UZUN_BASMA_MS = 550;

interface Acik {
  hedef: SilmeHedefi;
  secenek?: SilmeSecenek;
}

export function SilmeProvider({ children }: { children: ReactNode }) {
  const [menu, setMenu] = useState<(Acik & { x: number; y: number }) | null>(null);
  const [pencere, setPencere] = useState<Acik | null>(null);
  const [bildirim, setBildirim] = useState<{ id: string; baslik: string } | null>(null);
  const [duzenle, setDuzenle] = useState<Acik | null>(null);
  const [incele, setIncele] = useState<Acik | null>(null);
  const [mesaj, setMesaj] = useState<string | null>(null);
  const [belge, setBelge] = useState<{ islemId: string; kip: BelgeKipi } | null>(null);
  const [odeme, setOdeme] = useState<string | null>(null);
  const { pathname } = useLocation();
  const { belgeler } = useCariStore();
  const belgeSayim = useMemo(() => {
    const m = new Map<string, number>();
    for (const b of belgeler) m.set(b.islemId, (m.get(b.islemId) ?? 0) + 1);
    return m;
  }, [belgeler]);
  const ekran: Ekran = (['cari', 'kasa', 'banka', 'stok', 'cek'] as const).find((e) => pathname.startsWith(`/${e}`)) ?? (pathname.startsWith('/faturalar') ? 'fatura' : 'diger');
  useEffect(() => {
    if (!mesaj) return;
    const t = setTimeout(() => setMesaj(null), 3500);
    return () => clearTimeout(t);
  }, [mesaj]);
  const zamanlayici = useRef<ReturnType<typeof setTimeout> | null>(null);
  const baslangic = useRef<{ x: number; y: number } | null>(null);
  const uzunBasildi = useRef(false);

  const iptal = () => {
    if (zamanlayici.current) clearTimeout(zamanlayici.current);
    zamanlayici.current = null;
  };

  const hedef = useCallback<SilmeCtx['hedef']>(
    (h, secenek) => ({
      'data-silinebilir': '',
      // Satır klavyeyle odaklanabilsin (Shift+F10 / ContextMenu ile menü açılır).
      tabIndex: 0,
      onContextMenu: (e) => {
        e.preventDefault();
        e.stopPropagation();
        iptal();
        setMenu({ hedef: h, secenek, x: e.clientX, y: e.clientY });
      },
      // Klavye: odaktaki satırda Shift+F10 ya da ContextMenu tuşu menüyü açar.
      onKeyDown: (e: TusOlayi<HTMLElement>) => {
        if (!(e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10'))) return;
        e.preventDefault();
        e.stopPropagation();
        const r = e.currentTarget.getBoundingClientRect();
        setMenu({ hedef: h, secenek, x: r.left + Math.min(r.width / 2, 120), y: r.top + Math.min(r.height, 40) });
      },
      onTouchStart: (e: TouchEvent<HTMLElement>) => {
        const t = e.touches[0];
        if (!t || e.touches.length > 1) return;
        e.stopPropagation();
        uzunBasildi.current = false;
        baslangic.current = { x: t.clientX, y: t.clientY };
        iptal();
        zamanlayici.current = setTimeout(() => {
          uzunBasildi.current = true;
          navigator.vibrate?.(15);
          setMenu({ hedef: h, secenek, x: t.clientX, y: t.clientY });
        }, UZUN_BASMA_MS);
      },
      onTouchMove: (e: TouchEvent<HTMLElement>) => {
        const t = e.touches[0];
        const b = baslangic.current;
        if (t && b && Math.hypot(t.clientX - b.x, t.clientY - b.y) > 10) iptal();
      },
      onTouchEnd: (e: TouchEvent<HTMLElement>) => {
        iptal();
        // Uzun basmadan sonra gelen "tıklama" satırın kendi işlemini (ör. karta git) tetiklemesin.
        if (uzunBasildi.current) {
          e.preventDefault();
          uzunBasildi.current = false;
        }
      },
      onTouchCancel: iptal,
    }),
    [],
  );

  const silmeyiAc = useCallback((h: SilmeHedefi, secenek?: SilmeSecenek) => {
    setMenu(null);
    setPencere({ hedef: h, secenek });
  }, []);

  const bildirimiKapat = useCallback(() => setBildirim(null), []);
  const menuyuKapat = useCallback(() => setMenu(null), []);
  const duzenlemeyiAc = useCallback((h: SilmeHedefi, secenek?: SilmeSecenek) => {
    setMenu(null);
    setDuzenle({ hedef: h, secenek });
  }, []);
  const incelemeyiAc = useCallback((h: SilmeHedefi, secenek?: SilmeSecenek) => {
    setMenu(null);
    setIncele({ hedef: h, secenek });
  }, []);
  const belgeleriAc = useCallback((islemId: string, kip: BelgeKipi = 'goruntule') => {
    setMenu(null);
    setBelge({ islemId, kip });
  }, []);
  const odemeyiAc = useCallback((faturaId: string) => {
    setMenu(null);
    setOdeme(faturaId);
  }, []);
  const menuyuAc = useCallback((h: SilmeHedefi, x: number, y: number, secenek?: SilmeSecenek) => {
    iptal();
    setMenu({ hedef: h, secenek, x, y });
  }, []);
  const deger = useMemo(() => ({ hedef, silmeyiAc, duzenlemeyiAc, belgeleriAc, odemeyiAc, menuyuAc }), [hedef, silmeyiAc, duzenlemeyiAc, belgeleriAc, odemeyiAc, menuyuAc]);

  return (
    <Ctx.Provider value={deger}>
      <BelgeSayimCtx.Provider value={belgeSayim}>{children}</BelgeSayimCtx.Provider>
      {menu && (
        <BaglamMenusu
          {...menu}
          onKapat={menuyuKapat}
          onSil={() => silmeyiAc(menu.hedef, menu.secenek)}
          onDuzenle={() => duzenlemeyiAc(menu.hedef, menu.secenek)}
          onIncele={() => incelemeyiAc(menu.hedef, menu.secenek)}
          onBelge={belgeleriAc}
          onOdeme={odemeyiAc}
        />
      )}
      {odeme && <OdemeIsaretModal key={odeme} faturaId={odeme} onClose={() => setOdeme(null)} onMesaj={setMesaj} />}
      {belge && <BelgePenceresi key={`${belge.islemId}-${belge.kip}`} {...belge} onKapat={() => setBelge(null)} onMesaj={setMesaj} />}
      {duzenle && (
        <DuzenlePenceresi
          hedef={duzenle.hedef}
          ekran={ekran}
          onClose={() => setDuzenle(null)}
          onSaved={(m) => {
            setDuzenle(null);
            setMesaj(m);
            duzenle.secenek?.onDuzenlendi?.();
          }}
        />
      )}
      {incele?.hedef.tur === 'cari' && (
        <CariIncele
          id={incele.hedef.id}
          onClose={() => setIncele(null)}
          onSaved={(m) => {
            setIncele(null);
            setMesaj(m);
            incele.secenek?.onDuzenlendi?.();
          }}
        />
      )}
      {mesaj && (
        <div role="status" className="login-enter fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] left-1/2 lg:bottom-5 z-[60] flex -translate-x-1/2 items-center gap-2 rounded-full bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-xl print:hidden">
          <span className="grid size-5 place-items-center rounded-full bg-emerald-500">
            <CheckIcon className="size-3.5" />
          </span>
          {mesaj}
        </div>
      )}
      {pencere && (
        <SilmePenceresi
          {...pencere}
          onKapat={() => setPencere(null)}
          onSilindi={(id, baslik) => {
            setPencere(null);
            setBildirim({ id, baslik });
            pencere.secenek?.onSilindi?.();
          }}
        />
      )}
      {bildirim && <SilindiBildirimi key={bildirim.id} {...bildirim} onKapat={bildirimiKapat} />}
    </Ctx.Provider>
  );
}

/* ------------------------------------------------------------------ */

/**
 * Satırın görünür işlem düğmesi (⋯): sağ tık menüsünün aynısını açar (İncele, Düzenle, Belge, Sil…).
 * Her liste satırının sonuna koyun; sağ tık / uzun basma kısayol olarak kalır.
 */
export function SatirMenusu({ hedef: h, secenek, className = '' }: { hedef: SilmeHedefi; secenek?: SilmeSecenek; className?: string }) {
  const { menuyuAc } = useSilme();
  return (
    <button
      type="button"
      aria-label="İşlemler"
      aria-haspopup="menu"
      title="İşlemler (sağ tık da açar)"
      onClick={(e) => {
        e.stopPropagation();
        const r = e.currentTarget.getBoundingClientRect();
        menuyuAc(h, r.right - 240, r.bottom + 4, secenek);
      }}
      onContextMenu={(e) => {
        // Düğmeye sağ tık da aynı menüyü açar (tarayıcı menüsü değil).
        e.preventDefault();
        e.stopPropagation();
        const r = e.currentTarget.getBoundingClientRect();
        menuyuAc(h, r.right - 240, r.bottom + 4, secenek);
      }}
      className={`islem-menusu inline-grid size-8 shrink-0 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus-visible:bg-slate-100 focus-visible:text-slate-700 ${className}`}
    >
      <DotsIcon className="size-5" />
    </button>
  );
}

function BaglamMenusu({
  hedef,
  x,
  y,
  onKapat,
  onSil,
  onDuzenle,
  onIncele,
  onBelge,
  onOdeme,
}: Acik & { x: number; y: number; onKapat: () => void; onSil: () => void; onDuzenle: () => void; onIncele: () => void; onBelge: (islemId: string, kip: BelgeKipi) => void; onOdeme: (faturaId: string) => void }) {
  const store = useCariStore();
  const ref = useRef<HTMLDivElement>(null);
  const [konum, setKonum] = useState({ left: x, top: y });
  const plan = store.silmePlani(hedef);
  const islemId = store.hedefIslemId(hedef);
  const belgeSayisi = islemId ? store.belgelerOf(islemId).length : 0;
  // Vade takibindeki (vadeli / açık hesap) faturalarda "Ödendi işaretle".
  const takip = islemId ? (() => {
    const f = store.faturaOfIslem(islemId);
    return f ? store.faturaTakibi(f.id, bugunISO()) : undefined;
  })() : undefined;
  const [belgeAcik, setBelgeAcik] = useState(false);
  // Geniş ekranda alt menü yana açılır (sığmazsa sola); dar ekranda menünün içinde aşağı açılır.
  const yana = typeof window !== 'undefined' && window.innerWidth >= 560;
  const sola = yana && konum.left + 240 + 224 + 8 > window.innerWidth;

  const kapatRef = useRef(onKapat);
  useEffect(() => {
    kapatRef.current = onKapat;
  });

  // Açılınca ilk öğeye odaklan; kapanınca odağı önceki öğeye geri ver.
  useEffect(() => {
    const onceki = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>('[role="menuitem"]:not(:disabled)')?.focus({ preventScroll: true });
    return () => {
      if (onceki && document.contains(onceki)) onceki.focus({ preventScroll: true });
    };
  }, []);

  const oklaGez = (e: TusOlayi<HTMLDivElement>) => {
    const ogeler = Array.from(ref.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)') ?? []);
    if (!ogeler.length) return;
    const i = ogeler.indexOf(document.activeElement as HTMLElement);
    let sonraki: HTMLElement | undefined;
    if (e.key === 'ArrowDown') sonraki = ogeler[(i + 1) % ogeler.length];
    else if (e.key === 'ArrowUp') sonraki = ogeler[(i - 1 + ogeler.length) % ogeler.length];
    else if (e.key === 'Home') sonraki = ogeler[0];
    else if (e.key === 'End') sonraki = ogeler[ogeler.length - 1];
    else if (e.key === 'ArrowRight' && (document.activeElement as HTMLElement | null)?.getAttribute('aria-haspopup')) {
      e.preventDefault();
      setBelgeAcik(true);
      return;
    } else if (e.key === 'ArrowLeft' && belgeAcik) {
      e.preventDefault();
      setBelgeAcik(false);
      return;
    } else if (e.key === 'Tab') {
      e.preventDefault();
      kapatRef.current();
      return;
    } else return;
    e.preventDefault();
    sonraki?.focus();
  };

  // Menü ekran dışına taşmasın.
  useLayoutEffect(() => {
    const r = ref.current?.getBoundingClientRect();
    if (r) setKonum({ left: Math.max(8, Math.min(x, window.innerWidth - r.width - 8)), top: Math.max(8, Math.min(y, window.innerHeight - r.height - 8)) });
    // Dar ekranda alt menü aşağı açılınca menü yeniden sığdırılır.
  }, [x, y, belgeAcik]);

  useEffect(() => {
    const kapat = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) kapatRef.current();
    };
    const kaydir = () => kapatRef.current();
    // Menüyü açan dokunuş/tıklama hemen kapatmasın diye dinleyiciler bir sonraki turda eklenir.
    const t = setTimeout(() => {
      document.addEventListener('pointerdown', kapat, true);
      document.addEventListener('contextmenu', kapat, true);
      document.addEventListener('keydown', kapat);
      window.addEventListener('resize', kaydir);
      document.addEventListener('scroll', kaydir, true);
    }, 0);
    return () => {
      clearTimeout(t);
      document.removeEventListener('pointerdown', kapat, true);
      document.removeEventListener('contextmenu', kapat, true);
      document.removeEventListener('keydown', kapat);
      window.removeEventListener('resize', kaydir);
      document.removeEventListener('scroll', kaydir, true);
    };
  }, [x, y]);

  return (
    <div
      ref={ref}
      role="menu"
      style={{ left: konum.left, top: konum.top }}
      className="fixed z-[60] w-60 rounded-xl border border-slate-200 bg-white py-1 text-sm shadow-xl shadow-slate-900/10"
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={oklaGez}
    >
      <div className="border-b border-slate-100 px-3 py-2">
        <p className="truncate text-xs font-semibold text-slate-700">{plan.baslik}</p>
        {plan.ozet && <p className="truncate text-xs text-slate-400">{plan.ozet}</p>}
      </div>
      {hedef.tur === 'cari' && (
        <button type="button" role="menuitem" onClick={onIncele} className="flex w-full items-center gap-2 px-3 py-2.5 text-left font-medium text-slate-700 hover:bg-slate-50">
          <EyeIcon className="size-4" />
          İncele
        </button>
      )}
      <button type="button" role="menuitem" onClick={onDuzenle} className="flex w-full items-center gap-2 px-3 py-2.5 text-left font-medium text-slate-700 hover:bg-slate-50">
        <PencilIcon className="size-4" />
        Düzenle…
      </button>
      {takip && (
        <button type="button" role="menuitem" onClick={() => onOdeme(takip.fatura.id)} className="flex w-full items-center gap-2 px-3 py-2.5 text-left font-medium text-emerald-700 hover:bg-emerald-50">
          <CheckIcon className="size-4" />
          <span className="flex-1">{takip.kalan > 0 ? (takip.yon === 'tahsil' ? 'Tahsil edildi işaretle…' : 'Ödendi işaretle…') : 'Ödeme işaretleri…'}</span>
          {takip.odenen > 0 && takip.kalan > 0 && <span className="text-xs font-normal text-slate-400 tabular-nums">kalan {formatMoney(takip.kalan)}</span>}
        </button>
      )}
      {islemId && (
        <div className="relative" onMouseEnter={() => yana && setBelgeAcik(true)} onMouseLeave={() => yana && setBelgeAcik(false)}>
          <button
            type="button"
            role="menuitem"
            aria-haspopup="menu"
            aria-expanded={belgeAcik}
            onClick={() => setBelgeAcik((a) => yana || !a)}
            className={`flex w-full items-center gap-2 px-3 py-2.5 text-left font-medium text-slate-700 hover:bg-slate-50 ${belgeAcik ? 'bg-slate-50' : ''}`}
          >
            <PaperclipIcon className="size-4" />
            <span className="flex-1">Belge</span>
            {belgeSayisi > 0 && <span className="rounded-full bg-brand-50 px-1.5 text-xs font-semibold text-brand-700">{belgeSayisi}</span>}
            <ChevronRightIcon className={`size-4 text-slate-400 transition ${!yana && belgeAcik ? 'rotate-90' : ''}`} />
          </button>
          {belgeAcik && (
            <div
              role="menu"
              className={
                yana
                  ? `absolute top-0 z-[61] w-56 rounded-xl border border-slate-200 bg-white py-1 shadow-xl shadow-slate-900/10 ${sola ? 'right-full mr-1' : 'left-full ml-1'}`
                  : 'border-y border-slate-100 bg-slate-50/60 py-1 pl-4'
              }
            >
              <button type="button" role="menuitem" onClick={() => onBelge(islemId, 'ekle')} className="flex w-full items-center gap-2 px-3 py-2.5 text-left font-medium text-slate-700 hover:bg-slate-100/70">
                <PlusIcon className="size-4" />
                Belge ekle…
              </button>
              <button
                type="button"
                role="menuitem"
                disabled={!belgeSayisi}
                onClick={() => onBelge(islemId, 'goruntule')}
                className="flex w-full items-center gap-2 px-3 py-2.5 text-left font-medium text-slate-700 hover:bg-slate-100/70 disabled:cursor-not-allowed disabled:text-slate-300 disabled:hover:bg-transparent"
              >
                <EyeIcon className="size-4" />
                Belge görüntüle{belgeSayisi > 1 ? ` (${belgeSayisi})` : ''}
              </button>
              <button
                type="button"
                role="menuitem"
                disabled={!belgeSayisi}
                onClick={() => onBelge(islemId, 'sil')}
                className="flex w-full items-center gap-2 px-3 py-2.5 text-left font-medium text-rose-600 hover:bg-rose-50 disabled:cursor-not-allowed disabled:text-slate-300 disabled:hover:bg-transparent"
              >
                <TrashIcon className="size-4" />
                Belge sil…
              </button>
            </div>
          )}
        </div>
      )}
      <button type="button" role="menuitem" onClick={onSil} className="flex w-full items-center gap-2 px-3 py-2.5 text-left font-medium text-rose-600 hover:bg-rose-50">
        <TrashIcon className="size-4" />
        Sil…
      </button>
      <Link to="/son-silinenler" role="menuitem" onClick={onKapat} className="flex w-full items-center gap-2 px-3 py-2.5 text-slate-600 hover:bg-slate-50">
        <span aria-hidden className="w-4 text-center">↺</span>
        Son Silinenler
      </Link>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function SilmePenceresi({ hedef, onKapat, onSilindi }: Acik & { onKapat: () => void; onSilindi: (id: string, baslik: string) => void }) {
  const store = useCariStore();
  const { kullanici } = useAuth();
  const [adim, setAdim] = useState<'aciklama' | 'onay'>('aciklama');
  const [aciklama, setAciklama] = useState('');
  const [denendi, setDenendi] = useState(false);
  const [hata, setHata] = useState('');
  // Plan pencere açıldığı andaki veriyle sabitlenir; silindikten sonra "bulunamadı"ya dönmesin.
  const [plan] = useState(() => store.silmePlani(hedef));
  const aciklamaHata = aciklama.trim().length < 3 ? 'Silme nedenini yazın (en az 3 karakter).' : '';

  const devam = () => {
    setDenendi(true);
    if (!aciklamaHata) setAdim('onay');
  };
  const sil = () => {
    try {
      const k = store.sil(hedef, aciklama, kullanici?.adSoyad || kullanici?.eposta || 'Bilinmeyen kullanıcı');
      onSilindi(k.id, k.baslik);
    } catch (e) {
      setHata(e instanceof Error ? e.message : 'Silinemedi.');
    }
  };

  const ikon = (
    <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-rose-50 text-rose-600">
      <TrashIcon className="size-5" />
    </span>
  );

  return (
    <Modal
      open
      onClose={onKapat}
      icon={ikon}
      title={plan.engel ? 'Silinemez' : adim === 'onay' ? 'Silmeyi onaylayın' : 'Kaydı sil'}
      subtitle={plan.baslik}
      footer={
        plan.engel ? (
          <Button variant="secondary" onClick={onKapat}>
            Kapat
          </Button>
        ) : adim === 'aciklama' ? (
          <>
            <Button variant="secondary" onClick={onKapat}>
              Vazgeç
            </Button>
            <Button variant="danger" onClick={devam}>
              Devam
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={() => setAdim('aciklama')}>
              Geri
            </Button>
            <Button variant="danger" onClick={sil}>
              <TrashIcon className="size-4" />
              Evet, sil
            </Button>
          </>
        )
      }
    >
      <div className="space-y-4">
        <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="font-medium text-slate-900">{plan.baslik}</p>
            {plan.tutar != null && <p className="font-semibold text-slate-900 tabular-nums">{formatMoney(plan.tutar)}</p>}
          </div>
          {plan.ozet && <p className="mt-0.5 text-sm text-slate-500">{plan.ozet}</p>}
          {plan.etkiler.length > 0 && (
            <>
              {!plan.engel && <p className="mt-3 text-xs font-semibold tracking-wide text-slate-400 uppercase">Birlikte silinecekler</p>}
              <ul className="mt-1 space-y-1 text-sm text-slate-600">
                {plan.etkiler.map((e) => (
                  <li key={e} className="flex gap-2">
                    <span className="text-slate-300">•</span>
                    {e}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>

        {plan.engel ? (
          <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">{plan.engel}</p>
        ) : adim === 'aciklama' ? (
          <Field label="Silme açıklaması" required error={denendi && aciklamaHata} hint="Neden silindiği Son Silinenler listesinde görünür.">
            {(id) => (
              <textarea
                id={id}
                rows={3}
                value={aciklama}
                onChange={(e) => setAciklama(e.target.value)}
                placeholder="Örn. Yanlış cariye girilmişti"
                className={inputClass}
                onKeyDown={(e) => e.key === 'Enter' && (e.metaKey || e.ctrlKey) && devam()}
              />
            )}
          </Field>
        ) : (
          <div className="space-y-2 text-sm">
            <p className="text-slate-700">
              Bu kayıt ve yukarıdaki bağlı kayıtlar silinecek. Silinenler <strong>Son Silinenler</strong> bölümünden geri yüklenebilir.
            </p>
            <p className="rounded-xl bg-slate-50 px-3 py-2 text-slate-600">
              <span className="text-xs font-medium text-slate-400">Açıklama: </span>
              {aciklama.trim()}
            </p>
          </div>
        )}
        {hata && <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{hata}</p>}
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */

function SilindiBildirimi({ id, baslik, onKapat }: { id: string; baslik: string; onKapat: () => void }) {
  const store = useCariStore();
  const { kullanici } = useAuth();
  const [hata, setHata] = useState('');
  useEffect(() => {
    const t = setTimeout(onKapat, hata ? 8000 : 6000);
    return () => clearTimeout(t);
  }, [onKapat, hata]);

  const geriAl = () => {
    try {
      store.geriYukle(id, kullanici?.adSoyad || kullanici?.eposta || 'Bilinmeyen kullanıcı');
      onKapat();
    } catch (e) {
      setHata(e instanceof Error ? e.message : 'Geri alınamadı.');
    }
  };

  return (
    <div className="fixed inset-x-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-[60] sm:left-auto sm:right-6 sm:bottom-6 sm:w-96 print:hidden" role="status">
      <div className="rounded-2xl bg-slate-900 px-4 py-3 text-sm text-white shadow-xl">
        <div className="flex items-center gap-3">
          <p className="min-w-0 flex-1 truncate">
            <span className="text-slate-400">Silindi:</span> {baslik}
          </p>
          <button type="button" onClick={geriAl} className="shrink-0 font-semibold text-brand-300 hover:text-brand-200">
            Geri al
          </button>
          <button type="button" onClick={onKapat} aria-label="Kapat" className="shrink-0 text-slate-400 hover:text-white">
            <CloseIcon className="size-4" />
          </button>
        </div>
        {hata && <p className="mt-2 text-xs text-rose-300">{hata}</p>}
      </div>
    </div>
  );
}

/** Mobilde ve detay sayfalarında görünür "Sil" düğmesi (sağ tık olmayan cihazlar için). */
export function SilDugmesi({ hedef, onSilindi, className = '', etiket = 'Sil' }: { hedef: SilmeHedefi; onSilindi?: () => void; className?: string; etiket?: string }) {
  const { silmeyiAc } = useSilme();
  return (
    <Button variant="secondary" className={`text-rose-600 hover:bg-rose-50 ${className}`} onClick={() => silmeyiAc(hedef, { onSilindi })}>
      <TrashIcon className="size-4" />
      {etiket}
    </Button>
  );
}

/** Detay sayfaları için görünür "Düzenle" düğmesi. */
export function DuzenleDugmesi({ hedef, onDuzenlendi, className = '', etiket = 'Düzenle' }: { hedef: SilmeHedefi; onDuzenlendi?: () => void; className?: string; etiket?: string }) {
  const { duzenlemeyiAc } = useSilme();
  return (
    <Button variant="secondary" className={className} onClick={() => duzenlemeyiAc(hedef, { onDuzenlendi })}>
      <PencilIcon className="size-4" />
      {etiket}
    </Button>
  );
}

/**
 * Belgesi olan satırlarda küçük ataç: tıklayınca belgeler açılır. Belge yoksa hiçbir şey göstermez.
 * Satırın kendi tıklamasını (ör. karta git) tetiklemez.
 */
export function BelgeIsareti({ islemId, className = '' }: { islemId: string | undefined; className?: string }) {
  const sayim = useContext(BelgeSayimCtx);
  const { belgeleriAc } = useSilme();
  const n = islemId ? (sayim.get(islemId) ?? 0) : 0;
  if (!islemId || !n) return null;
  return (
    <button
      type="button"
      title={`${n} belge · görüntüle`}
      aria-label={`${n} belge görüntüle`}
      onClick={(e) => {
        e.stopPropagation();
        belgeleriAc(islemId, 'goruntule');
      }}
      onTouchStart={(e) => e.stopPropagation()}
      className={`inline-flex shrink-0 items-center gap-0.5 rounded-md px-1 py-0.5 align-middle text-slate-400 hover:bg-brand-50 hover:text-brand-600 print:hidden ${className}`}
    >
      <PaperclipIcon className="size-3.5" />
      {n > 1 && <span className="text-xs font-semibold tabular-nums">{n}</span>}
    </button>
  );
}

/** Cari kartını salt okunur önizleme olarak açar; penceredeki "Düzenle" ile düzenlemeye geçilebilir. */
function CariIncele({ id, onClose, onSaved }: { id: string; onClose: () => void; onSaved: (mesaj: string) => void }) {
  const store = useCariStore();
  const c = store.cariById(id);
  if (!c) return null;
  return <CariFormModal open incele cari={c} onClose={onClose} onSaved={(x) => onSaved(`${cariAdi(x)} güncellendi`)} />;
}
