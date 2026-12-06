import { useState, type ReactNode } from 'react';
import { TarihInput } from '@/components/TarihInput';
import { formatMoney } from '@muhasebe/shared';
import { Modal } from './Modal';
import { MoneyInput } from './MoneyInput';
import { Button, Field, inputClass } from './form';
import { FileIcon } from './icons';
import { islemTarihi, yilAraligi } from '@/data/calismaYili';
import { useBelgeAlani } from './belge/belgeAlani';
import { useKirli } from './useKirli';

export interface AcilisFisiDegeri {
  tarih: string;
  belgeNo: string;
  tutar: number;
  aciklama: string;
  /** Yalnızca yön seçimi olan fişlerde (cari): borç ya da alacak. */
  yon: 'borc' | 'alacak';
}

interface Props {
  /** Fişin yazılacağı hesap, örn. "Merkez Kasa · KASA-01". */
  hesap: string;
  /** Hesabın mevcut bakiyesi (kuruş; cari için borç − alacak). */
  mevcutBakiye: number;
  /** Bakiye gösterimi (cari için B/A rozetli). Verilmezse tutar. */
  bakiyeGoster?: (kurus: number) => ReactNode;
  /** true ise borç/alacak yönü seçilir (cari). false ise fiş her zaman giriştir (kasa, banka). */
  yonlu?: boolean;
  /** Seçilen tarihe göre sıradaki fiş no. */
  belgeNoUret: (tarih: string) => string;
  /** Kayıt; hata fırlatırsa mesaj formda gösterilir. */
  kaydet: (d: AcilisFisiDegeri) => void;
  /** Düzenleme: mevcut fişin değerleri. */
  duzenle?: AcilisFisiDegeri;
  onClose: () => void;
}

/**
 * Açılış fişi formu (kasa, banka hesabı, cari kart). Fiş yalnızca yazıldığı hesabın açılış/devir
 * bakiyesine işlenir; karşı hesaba (kasa/banka/cari) ya da gelir-gider/nakit akışına yansımaz.
 */
export function AcilisFisiModal({ hesap, mevcutBakiye, bakiyeGoster, yonlu, belgeNoUret, kaydet, duzenle, onClose }: Props) {
  const [tarih, setTarih] = useState(duzenle?.tarih ?? islemTarihi());
  const [belgeNo, setBelgeNo] = useState(() => duzenle?.belgeNo ?? belgeNoUret(islemTarihi()));
  const [belgeNoElle, setBelgeNoElle] = useState(!!duzenle);
  const [tutar, setTutar] = useState<number | null>(duzenle?.tutar ?? null);
  const [yon, setYon] = useState<'borc' | 'alacak'>(duzenle?.yon ?? 'borc');
  const [aciklama, setAciklama] = useState(duzenle?.aciklama ?? '');
  const [denendi, setDenendi] = useState(false);
  const [kayitHatasi, setKayitHatasi] = useState('');
  const belge = useBelgeAlani([{ tur: 'makbuz', etiket: 'Açılış fişi / belge görüntüsü' }]);
  const kirli = useKirli([tarih, belgeNo, tutar, yon, aciklama]);

  const goster = bakiyeGoster ?? ((k: number) => <span className="tabular-nums">{formatMoney(k)}</span>);
  const isaret = !yonlu || yon === 'borc' ? 1 : -1;
  const sonra = mevcutBakiye + isaret * (tutar ?? 0);
  const hata = !tutar || tutar <= 0 ? 'Tutar sıfırdan büyük olmalı.' : !belgeNo.trim() ? 'Fiş no zorunlu.' : !tarih ? 'Tarih zorunlu.' : '';

  function tarihDegis(t: string) {
    setTarih(t);
    // Fiş no elle değiştirilmediyse yeni tarihin yılına göre yeniden üret.
    if (!belgeNoElle && t) setBelgeNo(belgeNoUret(t));
  }

  async function gonder() {
    setDenendi(true);
    setKayitHatasi('');
    if (hata || !tutar) return;
    try {
      // Belge, fişin yazdığı işleme bağlanır (islemId kayıt sırasında yakalanır).
      await belge.kaydet(() => kaydet({ tarih, belgeNo: belgeNo.trim(), tutar, aciklama: aciklama.trim(), yon }));
    } catch (e) {
      setKayitHatasi(e instanceof Error ? e.message : 'Kaydedilemedi.');
    }
  }

  return (
    <Modal
      open
      kirli={kirli}
      onClose={onClose}
      title={duzenle ? 'Açılış Fişi · düzenle' : 'Açılış Fişi'}
      subtitle={hesap}
      icon={
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-600">
          <FileIcon className="size-[18px]" />
        </span>
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Vazgeç
          </Button>
          <Button onClick={() => void gonder()}>{duzenle ? 'Değişiklikleri kaydet' : 'Fişi kaydet'}</Button>
        </>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void gonder();
        }}
      >
        {yonlu && (
          <div role="radiogroup" aria-label="Bakiye yönü" className="grid grid-cols-2 gap-2">
            {(
              [
                ['borc', 'Borç', 'Cari bize borçlu (alacağımız)'],
                ['alacak', 'Alacak', 'Biz cariye borçluyuz'],
              ] as const
            ).map(([v, l, a]) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={yon === v}
                onClick={() => setYon(v)}
                className={`rounded-xl px-3 py-2.5 text-left ring-1 transition ring-inset ${
                  yon === v ? (v === 'borc' ? 'bg-emerald-50 ring-emerald-500/50' : 'bg-rose-50 ring-rose-500/50') : 'bg-white ring-slate-200 hover:bg-slate-50'
                }`}
              >
                <span className={`block text-sm font-semibold ${yon === v ? (v === 'borc' ? 'text-emerald-800' : 'text-rose-800') : 'text-slate-800'}`}>{l}</span>
                <span className="block text-xs text-slate-500">{a}</span>
              </button>
            ))}
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Tarih" required>
            {(id) => <TarihInput id={id} className={inputClass} {...yilAraligi()} value={tarih} onChange={(e) => tarihDegis(e.target.value)} />}
          </Field>
          <Field label="Fiş no" required>
            {(id) => (
              <input
                id={id}
                className={`${inputClass} font-mono`}
                value={belgeNo}
                onChange={(e) => {
                  setBelgeNo(e.target.value);
                  setBelgeNoElle(true);
                }}
              />
            )}
          </Field>
        </div>
        <Field label="Tutar" required error={denendi && hata}>
          {(id) => <MoneyInput id={id} value={tutar} onChange={setTutar} className="text-base font-semibold" />}
        </Field>
        <Field label="Açıklama">
          {(id) => <input id={id} className={inputClass} value={aciklama} onChange={(e) => setAciklama(e.target.value)} placeholder="Örn. 2025 yılından devir" />}
        </Field>

        <div className="grid grid-cols-3 divide-x divide-slate-200/70 rounded-2xl bg-slate-50 text-center ring-1 ring-slate-200/70 ring-inset">
          <div className="px-2 py-3">
            <p className="text-xs font-medium text-slate-500">Mevcut bakiye</p>
            <p className="mt-0.5 text-sm font-semibold">{goster(mevcutBakiye)}</p>
          </div>
          <div className="px-2 py-3">
            <p className="text-xs font-medium text-slate-500">{yonlu ? (yon === 'borc' ? 'Borç açılış' : 'Alacak açılış') : 'Açılış girişi'}</p>
            <p className={`mt-0.5 text-sm font-semibold tabular-nums ${isaret > 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
              {isaret > 0 ? '+' : '−'} {formatMoney(tutar ?? 0)}
            </p>
          </div>
          <div className="px-2 py-3">
            <p className="text-xs font-medium text-slate-500">Fiş sonrası</p>
            <p className="mt-0.5 text-sm font-semibold">{goster(sonra)}</p>
          </div>
        </div>

        <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-xs text-amber-900 ring-1 ring-amber-200/70 ring-inset">
          Açılış fişi yalnızca <b>bu hesabın açılış bakiyesine</b> yazılır. Kasa, banka veya başka bir cariye yansımaz; raporlarda
          devir olarak görünür, gelir-gider ve nakit akışına girmez.
        </p>
        {belge.alan}
        {kayitHatasi && (
          <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2.5 text-sm text-rose-800 ring-1 ring-rose-200 ring-inset">
            {kayitHatasi}
          </p>
        )}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
