/**
 * Sağ tık → Belge alt menüsünün pencereleri: belge ekle, belge görüntüle, belge sil.
 * Silinen belge Son Silinenler'e gider ve oradan geri yüklenebilir.
 */
import { Yukleniyor } from '@/components/Yukleniyor';
import { useState, type ReactNode } from 'react';
import { BELGE_TURU_ETIKET, belgePdfMi, belgeResimMi, formatBoyut, type BelgeKaydi } from '@muhasebe/shared';
import { useHamDepo } from '@/data/cariStore';
import { useAuth } from '@/auth/AuthContext';
import { Modal } from '@/components/Modal';
import { Button } from '@/components/form';
import { DownloadIcon, EyeIcon, PaperclipIcon, TrashIcon } from '@/components/icons';
import { KucukResim, islemBelgeSlotlari, kullaniciAdi, useBelgeAlani, useBlobUrl } from './belgeAlani';

export type BelgeKipi = 'ekle' | 'goruntule' | 'sil';

const zamanTR = (iso: string) => new Date(iso).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' });

export function BelgePenceresi({ islemId, kip, onKapat, onMesaj }: { islemId: string; kip: BelgeKipi; onKapat: () => void; onMesaj: (m: string) => void }) {
  const { state, store } = useHamDepo();
  const belgeler = state.belgeler.filter((b) => b.islemId === islemId);
  const plan = store.silmePlani({ tur: 'islem', islemId });
  const ikon = (
    <span className={`grid size-10 shrink-0 place-items-center rounded-2xl ${kip === 'sil' ? 'bg-rose-50 text-rose-600' : 'bg-brand-50 text-brand-600'}`}>
      {kip === 'sil' ? <TrashIcon className="size-5" /> : kip === 'goruntule' ? <EyeIcon className="size-5" /> : <PaperclipIcon className="size-5" />}
    </span>
  );
  const altBaslik = [plan.baslik, plan.ozet].filter(Boolean).join(' · ');
  if (kip === 'ekle') return <EklePenceresi islemId={islemId} ikon={ikon} altBaslik={altBaslik} onKapat={onKapat} onMesaj={onMesaj} />;
  if (kip === 'sil') return <SilPenceresi belgeler={belgeler} ikon={ikon} altBaslik={altBaslik} onKapat={onKapat} onMesaj={onMesaj} />;
  return <GoruntulePenceresi belgeler={belgeler} ikon={ikon} altBaslik={altBaslik} onKapat={onKapat} />;
}

/* ------------------------------------------------------------------ */

function EklePenceresi({ islemId, ikon, altBaslik, onKapat, onMesaj }: { islemId: string; ikon: ReactNode; altBaslik: string; onKapat: () => void; onMesaj: (m: string) => void }) {
  const { state } = useHamDepo();
  const [slotlar] = useState(() => islemBelgeSlotlari(state, islemId));
  const belge = useBelgeAlani(slotlar, { islemId, baslik: 'Eklenecek belgeler', aciklama: 'Resim (JPEG, PNG, WebP) veya PDF · dosya başına en fazla 10 MB' });
  const [hata, setHata] = useState('');
  const kaydet = async () => {
    if (!belge.degisti) {
      setHata('Önce bir dosya seçin.');
      return;
    }
    try {
      const n = belge.secilenSayisi;
      await belge.kaydet(() => undefined);
      onMesaj(n ? `${n} belge eklendi` : 'Belgeler güncellendi');
      onKapat();
    } catch (e) {
      setHata(e instanceof Error ? e.message : 'Belge eklenemedi.');
    }
  };
  return (
    <Modal
      open
      onClose={onKapat}
      icon={ikon}
      title="Belge ekle"
      subtitle={altBaslik}
      footer={
        <>
          <Button variant="secondary" onClick={onKapat}>
            Vazgeç
          </Button>
          <Button onClick={kaydet}>Belgeleri kaydet</Button>
        </>
      }
    >
      <div className="space-y-3">
        {belge.alan}
        {hata && <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{hata}</p>}
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */

function GoruntulePenceresi({ belgeler, ikon, altBaslik, onKapat }: { belgeler: BelgeKaydi[]; ikon: ReactNode; altBaslik: string; onKapat: () => void }) {
  const [seciliId, setSeciliId] = useState(belgeler[0]?.id);
  const secili = belgeler.find((b) => b.id === seciliId) ?? belgeler[0];
  return (
    <Modal open onClose={onKapat} icon={ikon} title="Belgeler" subtitle={altBaslik} size="xl">
      {!secili ? (
        <p className="rounded-xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">Bu işleme eklenmiş belge yok.</p>
      ) : (
        <div className="flex flex-col gap-4 lg:flex-row">
          {belgeler.length > 1 && (
            <ul className="flex gap-2 overflow-x-auto pb-1 lg:w-56 lg:shrink-0 lg:flex-col lg:overflow-visible">
              {belgeler.map((b) => (
                <li key={b.id} className="shrink-0">
                  <button
                    type="button"
                    onClick={() => setSeciliId(b.id)}
                    className={`flex w-48 items-center gap-2 rounded-xl border p-2 text-left lg:w-full ${b.id === secili.id ? 'border-brand-300 bg-brand-50' : 'border-slate-200 bg-white hover:bg-slate-50'}`}
                  >
                    <KucukResim mime={b.mime} kaynak={{ belge: b }} />
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-medium text-slate-700">{b.ad}</span>
                      <span className="block text-xs text-slate-400">{BELGE_TURU_ETIKET[b.tur]}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <Onizleme key={secili.id} belge={secili} />
        </div>
      )}
    </Modal>
  );
}

function Onizleme({ belge }: { belge: BelgeKaydi }) {
  const { url, yok } = useBlobUrl({ belge });
  const [resimHatasi, setResimHatasi] = useState(false);
  return (
    <div className="min-w-0 flex-1">
      <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-slate-800">{belge.ad}</p>
          <p className="text-xs text-slate-400">
            {BELGE_TURU_ETIKET[belge.tur]} · {formatBoyut(belge.boyut)} · {belge.ekleyen} · {zamanTR(belge.eklemeZamani)}
          </p>
        </div>
        {url && (
          <div className="flex gap-2">
            <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
              <EyeIcon className="size-3.5" />
              Yeni sekmede aç
            </a>
            <a href={url} download={belge.ad} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
              <DownloadIcon className="size-3.5" />
              İndir
            </a>
          </div>
        )}
      </div>
      <div className="grid min-h-64 place-items-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
        {!url ? (
          yok ? <p className="p-6 text-sm text-slate-500">Dosya bu tarayıcıda bulunamadı (başka bir cihazdan ya da tarayıcıdan eklenmiş olabilir).</p> : <Yukleniyor />
        ) : belgeResimMi(belge.mime) && !resimHatasi ? (
          <img src={url} alt={belge.ad} className="max-h-[65dvh] w-auto max-w-full object-contain" onError={() => setResimHatasi(true)} />
        ) : belgePdfMi(belge.mime) ? (
          <iframe src={url} title={belge.ad} className="h-[65dvh] w-full bg-white" />
        ) : (
          <p className="p-6 text-sm text-slate-500">Bu dosya türü önizlenemiyor; indirerek açabilirsiniz.</p>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function SilPenceresi({ belgeler, ikon, altBaslik, onKapat, onMesaj }: { belgeler: BelgeKaydi[]; ikon: ReactNode; altBaslik: string; onKapat: () => void; onMesaj: (m: string) => void }) {
  const { store } = useHamDepo();
  const { kullanici } = useAuth();
  const [onayId, setOnayId] = useState<string | null>(belgeler.length === 1 ? belgeler[0]!.id : null);
  const [hata, setHata] = useState('');
  const sil = (b: BelgeKaydi) => {
    try {
      store.belgeSil(b.id, 'Sağ tık menüsünden silindi', kullaniciAdi(kullanici));
      onMesaj(`Belge silindi · ${b.ad}`);
      if (belgeler.length <= 1) onKapat();
      else setOnayId(null);
    } catch (e) {
      setHata(e instanceof Error ? e.message : 'Belge silinemedi.');
    }
  };
  return (
    <Modal
      open
      onClose={onKapat}
      icon={ikon}
      title="Belge sil"
      subtitle={altBaslik}
      footer={
        <Button variant="secondary" onClick={onKapat}>
          Kapat
        </Button>
      }
    >
      {!belgeler.length ? (
        <p className="rounded-xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">Bu işleme eklenmiş belge yok.</p>
      ) : (
        <div className="space-y-3">
          <ul className="space-y-2">
            {belgeler.map((b) => (
              <li key={b.id} className={`rounded-xl border p-3 ${onayId === b.id ? 'border-rose-200 bg-rose-50/50' : 'border-slate-200'}`}>
                <div className="flex items-center gap-3">
                  <KucukResim mime={b.mime} kaynak={{ belge: b }} className="size-11" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-800">{b.ad}</p>
                    <p className="text-xs text-slate-400">
                      {BELGE_TURU_ETIKET[b.tur]} · {formatBoyut(b.boyut)}
                    </p>
                  </div>
                  {onayId !== b.id && (
                    <Button variant="secondary" className="px-3 text-rose-600 hover:bg-rose-50" onClick={() => setOnayId(b.id)}>
                      <TrashIcon className="size-4" />
                      Sil
                    </Button>
                  )}
                </div>
                {onayId === b.id && (
                  <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                    <p className="mr-auto text-sm text-slate-700">Bu belge silinsin mi? Son Silinenler'den geri yüklenebilir.</p>
                    <Button variant="secondary" onClick={() => setOnayId(null)}>
                      Vazgeç
                    </Button>
                    <Button variant="danger" onClick={() => sil(b)}>
                      Evet, sil
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          {hata && <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{hata}</p>}
        </div>
      )}
    </Modal>
  );
}
