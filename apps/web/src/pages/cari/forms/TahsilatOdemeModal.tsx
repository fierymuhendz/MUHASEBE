import { useState } from 'react';
import { TarihInput } from '@/components/TarihInput';
import { CARI_ISLEM_ETIKET, ODEME_SEKLI_ETIKET, formatMoney, type OdemeSekli } from '@muhasebe/shared';
import { Modal } from '@/components/Modal';
import { useKirli } from '@/components/useKirli';
import { MoneyInput } from '@/components/MoneyInput';
import { Button, Field, inputClass } from '@/components/form';
import { useCariStore } from '@/data/cariStore';
import { useBelgeAlani } from '@/components/belge/belgeAlani';
import { IslemSimge, cariAdi } from '../cariUi';
import { BakiyeEtkisi, Segment, type IslemFormProps } from './ortak';
import { islemTarihi, yilAraligi } from '@/data/calismaYili';

type Hesap = { id: string; ad: string };
/** Nakitte aktif kasalar, bankada aktif banka hesapları (varsayılan önce), kredi kartında POS hesapları. */
const hesaplarFn = (kasalar: Hesap[], bankalar: Hesap[], pos: Hesap[]) => (s: OdemeSekli): Hesap[] =>
  s === 'nakit' ? kasalar : s === 'banka' ? bankalar : pos;

export function TahsilatOdemeModal({
  tur,
  cari,
  duzenle,
  onClose,
  onSaved,
}: IslemFormProps & { tur: 'tahsilat' | 'odeme'; duzenle?: { tarih: string; belgeNo: string; odemeSekli: OdemeSekli; hesapId: string; tutar: number; aciklama: string } }) {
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
  const [tarih, setTarih] = useState(duzenle?.tarih ?? islemTarihi());
  const [belgeNo, setBelgeNo] = useState(() => duzenle?.belgeNo ?? store.sonrakiBelgeNo(tur));
  const [sekil, setSekil] = useState<OdemeSekli>(duzenle?.odemeSekli ?? 'nakit');
  const [hesapId, setHesapId] = useState(duzenle?.hesapId ?? hesaplar('nakit')[0]?.id ?? '');
  const [tutar, setTutar] = useState<number | null>(duzenle?.tutar ?? null);
  const [aciklama, setAciklama] = useState(duzenle?.aciklama ?? '');
  const [denendi, setDenendi] = useState(false);
  const [kayitHatasi, setKayitHatasi] = useState('');
  const belge = useBelgeAlani([{ tur: sekil === 'banka' ? 'dekont' : 'makbuz', etiket: sekil === 'banka' ? 'Dekont / fiş görüntüsü' : `${tur === 'tahsilat' ? 'Tahsilat' : 'Ödeme'} fişi / makbuz görüntüsü` }]);

  const kasaYetersiz = sekil === 'nakit' && tur === 'odeme' && !!tutar && tutar > store.kasaBakiyesi(hesapId);
  const bankaYetersiz = sekil === 'banka' && tur === 'odeme' && !!tutar && tutar > store.bankaBakiyesi(hesapId);
  const hata = kasaYetersiz
    ? `Kasa bakiyesi yetersiz (mevcut ${formatMoney(store.kasaBakiyesi(hesapId))}).`
    : bankaYetersiz
      ? `Banka bakiyesi yetersiz (mevcut ${formatMoney(store.bankaBakiyesi(hesapId))}).`
    : !tutar || tutar <= 0 ? 'Tutar sıfırdan büyük olmalı.' : !belgeNo.trim() ? 'Belge no zorunlu.' : !tarih ? 'Tarih zorunlu.' : '';

  async function kaydet() {
    setDenendi(true);
    if (hata || !tutar) return;
    try {
      await belge.kaydet(() => store.tahsilatOdemeKaydet({ tur, cariId: cari.id, tarih, belgeNo: belgeNo.trim(), odemeSekli: sekil, hesapId, tutar, aciklama: aciklama.trim() }));
    } catch (e) {
      setKayitHatasi(e instanceof Error ? e.message : String(e));
      return;
    }
    onSaved(`${CARI_ISLEM_ETIKET[tur]} ${duzenle ? 'güncellendi' : 'kaydedildi'} · ${formatMoney(tutar)}`);
  }

  const tahsilat = tur === 'tahsilat';
  const kirli = useKirli([tarih, belgeNo, sekil, hesapId, tutar, aciklama]);

  return (
    <Modal
      kirli={kirli}
      open
      onClose={onClose}
      title={duzenle ? `${CARI_ISLEM_ETIKET[tur]} · düzenle` : CARI_ISLEM_ETIKET[tur]}
      subtitle={`${cariAdi(cari)} · ${cari.kod}`}
      icon={<IslemSimge tur={tur} className="size-10" />}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Vazgeç
          </Button>
          <Button onClick={kaydet}>{duzenle ? 'Değişiklikleri kaydet' : tahsilat ? 'Tahsilatı kaydet' : 'Ödemeyi kaydet'}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Tarih" required>
            {(id) => <TarihInput id={id} className={inputClass} {...yilAraligi()} value={tarih} onChange={(e) => setTarih(e.target.value)} />}
          </Field>
          <Field label="Belge no" required>
            {(id) => <input id={id} autoCapitalize="characters" autoCorrect="off" spellCheck={false} enterKeyHint="next" className={`${inputClass} font-mono`} value={belgeNo} onChange={(e) => setBelgeNo(e.target.value)} />}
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
        {belge.alan}
      </div>
    </Modal>
  );
}
