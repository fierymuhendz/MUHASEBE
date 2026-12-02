import { useState } from 'react';
import { CARI_ISLEM_ETIKET, ODEME_SEKLI_ETIKET, formatMoney, type OdemeSekli } from '@muhasebe/shared';
import { Modal } from '@/components/Modal';
import { MoneyInput } from '@/components/MoneyInput';
import { Button, Field, bugunISO, inputClass } from '@/components/form';
import { useCariStore } from '@/data/cariStore';
import { IslemSimge, cariAdi } from '../cariUi';
import { BakiyeEtkisi, Segment, type IslemFormProps } from './ortak';

type Hesap = { id: string; ad: string };
/** Nakitte aktif kasalar, bankada aktif banka hesapları (varsayılan önce), kredi kartında POS hesapları. */
const hesaplarFn = (kasalar: Hesap[], bankalar: Hesap[], pos: Hesap[]) => (s: OdemeSekli): Hesap[] =>
  s === 'nakit' ? kasalar : s === 'banka' ? bankalar : pos;

export function TahsilatOdemeModal({ tur, cari, onClose, onSaved }: IslemFormProps & { tur: 'tahsilat' | 'odeme' }) {
  const store = useCariStore();
  const kasalar = store.kasalar
    .filter((k) => k.aktif)
    .sort((a, b) => Number(b.varsayilan) - Number(a.varsayilan))
    .map((k) => ({ id: k.id, ad: `${k.ad} · bakiye ${formatMoney(store.kasaBakiyesi(k.id))}` }));
  const bankalar = store.bankaHesaplari
    .filter((b) => b.aktif)
    .sort((a, b) => Number(b.varsayilan) - Number(a.varsayilan))
    .map((b) => ({ id: b.id, ad: `${b.ad} · bakiye ${formatMoney(store.bankaBakiyesi(b.id))}` }));
  const hesaplar = hesaplarFn(kasalar, bankalar, store.posHesaplari);
  const [tarih, setTarih] = useState(bugunISO());
  const [belgeNo, setBelgeNo] = useState(() => store.sonrakiBelgeNo(tur));
  const [sekil, setSekil] = useState<OdemeSekli>('nakit');
  const [hesapId, setHesapId] = useState(hesaplar('nakit')[0]?.id ?? '');
  const [tutar, setTutar] = useState<number | null>(null);
  const [aciklama, setAciklama] = useState('');
  const [denendi, setDenendi] = useState(false);
  const [kayitHatasi, setKayitHatasi] = useState('');

  const kasaYetersiz = sekil === 'nakit' && tur === 'odeme' && !!tutar && tutar > store.kasaBakiyesi(hesapId);
  const bankaYetersiz = sekil === 'banka' && tur === 'odeme' && !!tutar && tutar > store.bankaBakiyesi(hesapId);
  const hata = kasaYetersiz
    ? `Kasa bakiyesi yetersiz (mevcut ${formatMoney(store.kasaBakiyesi(hesapId))}).`
    : bankaYetersiz
      ? `Banka bakiyesi yetersiz (mevcut ${formatMoney(store.bankaBakiyesi(hesapId))}).`
    : !tutar || tutar <= 0 ? 'Tutar sıfırdan büyük olmalı.' : !belgeNo.trim() ? 'Belge no zorunlu.' : !tarih ? 'Tarih zorunlu.' : '';

  function kaydet() {
    setDenendi(true);
    if (hata || !tutar) return;
    try {
      store.tahsilatOdemeKaydet({ tur, cariId: cari.id, tarih, belgeNo: belgeNo.trim(), odemeSekli: sekil, hesapId, tutar, aciklama: aciklama.trim() });
    } catch (e) {
      setKayitHatasi(e instanceof Error ? e.message : String(e));
      return;
    }
    onSaved(`${CARI_ISLEM_ETIKET[tur]} kaydedildi · ${formatMoney(tutar)}`);
  }

  const tahsilat = tur === 'tahsilat';
  return (
    <Modal
      open
      onClose={onClose}
      title={CARI_ISLEM_ETIKET[tur]}
      subtitle={`${cariAdi(cari)} · ${cari.kod}`}
      icon={<IslemSimge tur={tur} className="size-10" />}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Vazgeç
          </Button>
          <Button onClick={kaydet}>{tahsilat ? 'Tahsilatı kaydet' : 'Ödemeyi kaydet'}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Tarih" required>
            {(id) => <input id={id} type="date" className={inputClass} value={tarih} onChange={(e) => setTarih(e.target.value)} />}
          </Field>
          <Field label="Belge no" required>
            {(id) => <input id={id} className={`${inputClass} font-mono`} value={belgeNo} onChange={(e) => setBelgeNo(e.target.value)} />}
          </Field>
        </div>
        <div>
          <span className="mb-1.5 block text-xs font-medium text-slate-600">{tahsilat ? 'Tahsilat şekli' : 'Ödeme şekli'}</span>
          <Segment
            label="Ödeme şekli"
            value={sekil}
            onChange={(s) => {
              setSekil(s);
              setHesapId(hesaplar(s)[0]?.id ?? '');
            }}
            options={(Object.keys(ODEME_SEKLI_ETIKET) as OdemeSekli[]).map((k) => ({ value: k, label: ODEME_SEKLI_ETIKET[k] }))}
          />
        </div>
        <Field label={sekil === 'nakit' ? 'Kasa' : sekil === 'banka' ? 'Banka hesabı' : 'POS hesabı'}>
          {(id) => (
            <select id={id} className={inputClass} value={hesapId} onChange={(e) => setHesapId(e.target.value)}>
              {hesaplar(sekil).map((h) => (
                <option key={h.id} value={h.id}>
                  {h.ad}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Tutar" required error={(denendi || kasaYetersiz || bankaYetersiz) && (hata || kayitHatasi)}>
          {(id) => <MoneyInput id={id} value={tutar} onChange={setTutar} className="text-base font-semibold" />}
        </Field>
        <Field label="Açıklama">
          {(id) => (
            <input id={id} className={inputClass} value={aciklama} onChange={(e) => setAciklama(e.target.value)} placeholder={tahsilat ? 'Örn. Kasım ayı tahsilatı' : 'Örn. Fatura ödemesi'} />
          )}
        </Field>
        <BakiyeEtkisi cari={cari} tur={tur} tutar={tutar} />
      </div>
    </Modal>
  );
}
