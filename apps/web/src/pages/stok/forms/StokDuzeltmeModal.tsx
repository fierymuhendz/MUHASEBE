import { useState } from 'react';
import { TarihInput } from '@/components/TarihInput';
import { STOK_HAREKET_ETIKET, formatMiktar, formatMoney, type StokKart } from '@muhasebe/shared';
import { Modal } from '@/components/Modal';
import { useBelgeAlani } from '@/components/belge/belgeAlani';
import { useKirli } from '@/components/useKirli';
import { MoneyInput } from '@/components/MoneyInput';
import { Button, Field, inputClass } from '@/components/form';
import { SwapIcon } from '@/components/icons';
import { useCariStore } from '@/data/cariStore';
import { parseMiktar } from '../stokUi';
import { islemTarihi, yilAraligi } from '@/data/calismaYili';

type Tur = 'sayim-fazlasi' | 'fire' | 'devir';
const TURLER: { tur: Tur; aciklama: string }[] = [
  { tur: 'sayim-fazlasi', aciklama: 'Sayımda fazla çıkan miktar, ortalama maliyetle girer' },
  { tur: 'fire', aciklama: 'Kırık, bozulan veya sayımda eksik çıkan miktar' },
  { tur: 'devir', aciklama: 'Önceki dönemden devreden / açılış miktarı, girilen maliyetle' },
];

/** Stok düzeltme fişi: sayım fazlası, fire / sayım eksiği veya açılış girişi. */
export function StokDuzeltmeModal({
  stok,
  duzenle,
  onClose,
  onSaved,
}: {
  stok: StokKart;
  /** Düzenleme: mevcut fişin değerleri. */
  duzenle?: { tur: Tur; tarih: string; belgeNo: string; miktar: number; birimMaliyet: number; aciklama: string };
  onClose: () => void;
  onSaved: (m: string) => void;
}) {
  const store = useCariStore();
  const ozet = store.stokHesabi(stok.id).ozet;
  const [tur, setTur] = useState<Tur>(duzenle?.tur ?? 'fire');
  const [tarih, setTarih] = useState(duzenle?.tarih ?? islemTarihi());
  const [belgeNo, setBelgeNo] = useState(() => duzenle?.belgeNo ?? store.sonrakiStokBelgeNo());
  const [miktar, setMiktar] = useState(duzenle ? String(duzenle.miktar).replace('.', ',') : '');
  const [maliyet, setMaliyet] = useState<number | null>(duzenle?.tur === 'devir' ? duzenle.birimMaliyet : ozet.ortalamaMaliyet || stok.alisFiyati);
  const [aciklama, setAciklama] = useState(duzenle?.aciklama ?? '');
  const [hata, setHata] = useState('');
  const belge = useBelgeAlani([{ tur: 'diger', etiket: 'Sayım tutanağı / belge görüntüsü' }]);
  const kirli = useKirli([tur, tarih, belgeNo, miktar, maliyet, aciklama]);

  const m = parseMiktar(miktar);
  const giris = tur !== 'fire';
  const yeniKalan = ozet.kalan + (giris ? m : -m);

  async function kaydet() {
    setHata('');
    try {
      if (!belgeNo.trim()) throw new Error('Belge no zorunlu.');
      await belge.kaydet(() => store.stokDuzeltmeKaydet({ stokId: stok.id, tur, tarih, belgeNo: belgeNo.trim(), miktar: m, birimMaliyet: tur === 'devir' ? (maliyet ?? 0) : undefined, aciklama: aciklama.trim() || STOK_HAREKET_ETIKET[tur] }));
      onSaved(`${STOK_HAREKET_ETIKET[tur]} ${duzenle ? 'güncellendi' : 'kaydedildi'} · ${formatMiktar(m)} ${stok.birim}`);
    } catch (e) {
      setHata((e as Error).message);
    }
  }

  return (
    <Modal
      open
      kirli={kirli}
      onClose={onClose}
      title={duzenle ? 'Stok düzeltme · düzenle' : 'Stok düzeltme'}
      subtitle={`${stok.kod} · ${stok.ad}`}
      icon={
        <span className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-white">
          <SwapIcon className="size-5" />
        </span>
      }
      footer={
        <>
          {hata && <p className="mr-auto text-xs text-rose-600">{hata}</p>}
          <Button variant="secondary" onClick={onClose}>
            Vazgeç
          </Button>
          <Button onClick={() => void kaydet()}>{duzenle ? 'Değişiklikleri kaydet' : 'Kaydet'}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-2" role="radiogroup" aria-label="Düzeltme türü">
          {TURLER.map((t) => (
            <button
              key={t.tur}
              type="button"
              role="radio"
              aria-checked={tur === t.tur}
              onClick={() => setTur(t.tur)}
              className={`rounded-xl px-3 py-2 text-left ring-1 transition ${tur === t.tur ? 'bg-brand-50 ring-brand-500' : 'ring-slate-200 hover:bg-slate-50'}`}
            >
              <p className="text-sm font-medium text-slate-900">{STOK_HAREKET_ETIKET[t.tur]}</p>
              <p className="text-xs text-slate-500">{t.aciklama}</p>
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Belge no" required>
            {(id) => <input id={id} autoCapitalize="characters" autoCorrect="off" spellCheck={false} enterKeyHint="next" className={`${inputClass} font-mono`} value={belgeNo} onChange={(e) => setBelgeNo(e.target.value)} />}
          </Field>
          <Field label="Tarih" required>
            {(id) => <TarihInput id={id} className={inputClass} {...yilAraligi()} value={tarih} onChange={(e) => setTarih(e.target.value)} />}
          </Field>
          <Field label={`Miktar (${stok.birim})`} required>
            {(id) => <input id={id} inputMode="decimal" className={`${inputClass} text-right`} value={miktar} onChange={(e) => setMiktar(e.target.value.replace(/[^\d.,]/g, ''))} />}
          </Field>
          {tur === 'devir' ? (
            <Field label="Birim maliyet">{(id) => <MoneyInput id={id} value={maliyet} onChange={setMaliyet} />}</Field>
          ) : (
            <Field label="Açıklama">{(id) => <input id={id} className={inputClass} value={aciklama} onChange={(e) => setAciklama(e.target.value)} />}</Field>
          )}
        </div>
        <div className="grid grid-cols-3 divide-x divide-slate-200/70 rounded-2xl bg-slate-50 text-center ring-1 ring-slate-200/70 ring-inset">
          <div className="px-2 py-3">
            <p className="text-xs font-medium text-slate-500">Mevcut</p>
            <p className="text-sm font-semibold tabular-nums">
              {formatMiktar(ozet.kalan)} {stok.birim}
            </p>
          </div>
          <div className="px-2 py-3">
            <p className="text-xs font-medium text-slate-500">{giris ? 'Giriş' : 'Çıkış'}</p>
            <p className={`text-sm font-semibold tabular-nums ${giris ? 'text-emerald-700' : 'text-rose-700'}`}>
              {giris ? '+' : '−'} {formatMiktar(m)}
            </p>
          </div>
          <div className="px-2 py-3">
            <p className="text-xs font-medium text-slate-500">Yeni kalan</p>
            <p className={`text-sm font-semibold tabular-nums ${yeniKalan < 0 ? 'text-rose-600' : ''}`}>{formatMiktar(yeniKalan)}</p>
          </div>
        </div>
        <p className="text-xs text-slate-400">Ortalama maliyet: {formatMoney(ozet.ortalamaMaliyet)} / {stok.birim}</p>
        {belge.alan}
      </div>
    </Modal>
  );
}
