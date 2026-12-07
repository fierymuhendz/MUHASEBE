import { useMemo, useState } from 'react';
import { SILINEN_MODUL_ETIKET, formatMoney, type SilinenKayit, type SilinenModul } from '@muhasebe/shared';
import { PageHeader } from '@/components/PageHeader';
import { Modal } from '@/components/Modal';
import { Button, inputClass } from '@/components/form';
import { SearchIcon, TrashIcon } from '@/components/icons';
import { useCariStore } from '@/data/cariStore';
import { useAuth } from '@/auth/AuthContext';

const MODULLER = Object.keys(SILINEN_MODUL_ETIKET) as SilinenModul[];
const KART_ETIKET: Record<SilinenKayit['tur'], string> = { islem: 'İşlem', belge: 'Belge', cari: 'Cari kartı', kasa: 'Kasa kartı', 'banka-hesabi': 'Banka hesabı', stok: 'Stok kartı' };

const zamanTR = (iso: string) =>
  new Date(iso).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export function SonSilinenlerPage() {
  const store = useCariStore();
  const [modul, setModul] = useState<SilinenModul | ''>('');
  const [durum, setDurum] = useState<'silinen' | 'geri' | ''>('silinen');
  const [ara, setAra] = useState('');
  const [secili, setSecili] = useState<SilinenKayit | null>(null);

  const liste = useMemo(() => {
    const q = ara.trim().toLocaleLowerCase('tr-TR');
    return store.silinenler.filter(
      (k) =>
        (!modul || k.modul === modul) &&
        (!durum || (durum === 'geri' ? !!k.geriYukleme : !k.geriYukleme)) &&
        (!q || [k.baslik, k.ozet, k.aciklama, k.silen].some((x) => x.toLocaleLowerCase('tr-TR').includes(q))),
    );
  }, [store.silinenler, modul, durum, ara]);

  const sayac = (m: SilinenModul | '') => store.silinenler.filter((k) => !k.geriYukleme && (!m || k.modul === m)).length;

  return (
    <div>
      <PageHeader
        title="Son Silinenler"
        description="Silinen işlemler, faturalar ve kartlar; silme açıklaması, silen kişi ve zamanı. Buradan geri yükleyebilirsiniz."
      />

      <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-3 sm:p-4">
        <div className="-mx-1 flex gap-1 overflow-x-auto pb-1 kaydir-ipucu">
          {(['', ...MODULLER] as const).map((m) => (
            <button
              key={m || 'tum'}
              type="button"
              onClick={() => setModul(m)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-medium ${modul === m ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
            >
              {m ? SILINEN_MODUL_ETIKET[m] : 'Tümü'}
              <span className={`ml-1.5 text-xs ${modul === m ? 'text-brand-100' : 'text-slate-400'}`}>{sayac(m)}</span>
            </button>
          ))}
        </div>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
            <input value={ara} onChange={(e) => setAra(e.target.value)} placeholder="Belge no, cari, açıklama, kullanıcı…" className={`${inputClass} pl-9`} />
          </div>
          <select value={durum} onChange={(e) => setDurum(e.target.value as typeof durum)} className={`${inputClass} sm:w-48`}>
            <option value="silinen">Silinmiş olanlar</option>
            <option value="geri">Geri yüklenenler</option>
            <option value="">Tümü</option>
          </select>
        </div>
      </div>

      {liste.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-slate-100 text-slate-400">
            <TrashIcon className="size-6" />
          </span>
          <p className="mt-3 font-medium text-slate-700">Silinen kayıt yok</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
            Bir kaydı silmek için listede satıra sağ tıklayın (telefonda satıra basılı tutun) ve “Sil”i seçin.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {liste.map((k) => (
            <li key={k.id} className={`rounded-2xl border bg-white p-4 ${k.geriYukleme ? 'border-emerald-200 bg-emerald-50/30' : 'border-slate-200'}`}>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-600">{SILINEN_MODUL_ETIKET[k.modul]}</span>
                    {k.tur !== 'islem' && <span className="rounded-md bg-violet-50 px-1.5 py-0.5 text-xs font-medium text-violet-700">{KART_ETIKET[k.tur]}</span>}
                    <p className="font-semibold text-slate-900">{k.baslik}</p>
                    {k.tutar != null && <p className="font-semibold text-slate-900 tabular-nums sm:ml-auto">{formatMoney(k.tutar)}</p>}
                  </div>
                  {k.ozet && <p className="mt-0.5 text-sm text-slate-500">{k.ozet}</p>}
                  {k.etkiler.length > 0 && <p className="mt-1 text-xs text-slate-400">{k.etkiler.join(' · ')}</p>}
                  <p className="mt-2 rounded-xl bg-rose-50/60 px-3 py-2 text-sm text-slate-700">
                    <span className="text-xs font-medium text-rose-500">Silme açıklaması: </span>
                    {k.aciklama}
                  </p>
                  <p className="mt-2 text-xs text-slate-500">
                    <span className="font-medium text-slate-700">{k.silen}</span> sildi · {zamanTR(k.silmeZamani)}
                    {k.geriYukleme && (
                      <span className="text-emerald-700">
                        {' '}
                        · <span className="font-medium">{k.geriYukleme.kullanici}</span> geri yükledi · {zamanTR(k.geriYukleme.zaman)}
                      </span>
                    )}
                  </p>
                </div>
                {!k.geriYukleme && (
                  <Button variant="secondary" className="shrink-0" onClick={() => setSecili(k)}>
                    ↺ Geri yükle
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {secili && <GeriYukleOnay kayit={secili} onKapat={() => setSecili(null)} />}
    </div>
  );
}

function GeriYukleOnay({ kayit, onKapat }: { kayit: SilinenKayit; onKapat: () => void }) {
  const store = useCariStore();
  const { kullanici } = useAuth();
  const [hata, setHata] = useState('');
  const engel = store.geriYuklemeEngeli(kayit.id);

  const onayla = () => {
    try {
      store.geriYukle(kayit.id, kullanici?.adSoyad || kullanici?.eposta || 'Bilinmeyen kullanıcı');
      onKapat();
    } catch (e) {
      setHata(e instanceof Error ? e.message : 'Geri yüklenemedi.');
    }
  };

  return (
    <Modal
      open
      onClose={onKapat}
      title="Geri yükle"
      subtitle={kayit.baslik}
      footer={
        <>
          <Button variant="secondary" onClick={onKapat}>
            Vazgeç
          </Button>
          {!engel && <Button onClick={onayla}>Geri yükle</Button>}
        </>
      }
    >
      <div className="space-y-3 text-sm">
        <p className="text-slate-700">
          {kayit.tur === 'belge'
            ? 'Belge, bağlı olduğu işleme yeniden eklenir.'
            : 'Kayıt, birlikte silinen bağlı satırlarıyla (cari, kasa, banka, stok, çek durumu ve ekli belgeler) silinmeden önceki haliyle geri yazılır.'}
        </p>
        {kayit.etkiler.length > 0 && (
          <ul className="space-y-1 rounded-xl bg-slate-50 px-3 py-2 text-slate-600">
            {kayit.etkiler.map((e) => (
              <li key={e}>• {e}</li>
            ))}
          </ul>
        )}
        {(engel || hata) && <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-800">{hata || engel}</p>}
      </div>
    </Modal>
  );
}
