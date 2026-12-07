import { useState } from 'react';
import { TarihInput } from '@/components/TarihInput';
import { formatMoney } from '@muhasebe/shared';
import { Modal } from '@/components/Modal';
import { MoneyInput } from '@/components/MoneyInput';
import { Button, Field, inputClass } from '@/components/form';
import { CashIcon } from '@/components/icons';
import { useCariStore } from '@/data/cariStore';
import type { Kasa } from '@muhasebe/shared';
import { islemTarihi, yilAraligi } from '@/data/calismaYili';

/** Yeni kasa tanımı ya da düzenleme (`duzenle`). Açılış bakiyesi girilirse devir hareketi oluşur. */
export function KasaFormModal({ duzenle, onClose, onSaved }: { duzenle?: Kasa; onClose: () => void; onSaved: (kasa: Kasa, mesaj: string) => void }) {
  const store = useCariStore();
  const [kod, setKod] = useState(() => duzenle?.kod ?? store.sonrakiKasaKod());
  const [ad, setAd] = useState(duzenle?.ad ?? '');
  const [aciklama, setAciklama] = useState(duzenle?.aciklama ?? '');
  const [acilis, setAcilis] = useState<number | null>(null);
  const [acilisTarihi, setAcilisTarihi] = useState(islemTarihi());
  const [varsayilan, setVarsayilan] = useState(duzenle?.varsayilan ?? false);
  const [denendi, setDenendi] = useState(false);
  const [kayitHatasi, setKayitHatasi] = useState('');

  const hata = !kod.trim() ? 'Kasa kodu zorunlu.' : !ad.trim() ? 'Kasa adı zorunlu.' : acilis != null && acilis < 0 ? 'Açılış bakiyesi eksi olamaz.' : '';

  function kaydet() {
    setDenendi(true);
    if (hata) return;
    try {
      if (duzenle) {
        const k = store.kasaGuncelle(duzenle.id, { kod: kod.trim(), ad: ad.trim(), aciklama: aciklama.trim() || undefined, varsayilan });
        onSaved(k, `${k.ad} güncellendi`);
        return;
      }
      const kasa = store.kasaKaydet({ kod: kod.trim(), ad: ad.trim(), aciklama: aciklama.trim() || undefined, acilisBakiyesi: acilis ?? 0, acilisTarihi, varsayilan });
      onSaved(kasa, `${kasa.ad} oluşturuldu${acilis ? ` · açılış ${formatMoney(acilis)}` : ''}`);
    } catch (e) {
      setKayitHatasi(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={duzenle ? 'Kasayı düzenle' : 'Yeni kasa'}
      subtitle={duzenle ? `${duzenle.kod} · ${duzenle.ad}` : 'Örn. şube kasası veya döviz kasası'}
      icon={
        <span className="grid size-10 place-items-center rounded-xl bg-amber-50 text-amber-600">
          <CashIcon className="size-5" />
        </span>
      }
      footer={
        <>
          {((denendi && hata) || kayitHatasi) && <p className="mr-auto text-xs text-rose-600">{(denendi && hata) || kayitHatasi}</p>}
          <Button variant="secondary" onClick={onClose}>
            Vazgeç
          </Button>
          <Button onClick={kaydet}>{duzenle ? 'Değişiklikleri kaydet' : 'Kasayı oluştur'}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-3">
          <Field label="Kod" required>
            {(id) => <input id={id} className={`${inputClass} font-mono`} value={kod} onChange={(e) => setKod(e.target.value)} />}
          </Field>
          <Field label="Kasa adı" required className="col-span-2" error={denendi && !ad.trim() && 'Kasa adı zorunlu.'}>
            {(id) => <input id={id} className={inputClass} value={ad} onChange={(e) => setAd(e.target.value)} placeholder="Örn. Şube Kasası" />}
          </Field>
        </div>
        {!duzenle && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Açılış bakiyesi" hint="Boş bırakılabilir">
            {(id) => <MoneyInput id={id} value={acilis} onChange={setAcilis} />}
          </Field>
          <Field label="Açılış tarihi">
            {(id) => <TarihInput id={id} className={inputClass} {...yilAraligi()} value={acilisTarihi} onChange={(e) => setAcilisTarihi(e.target.value)} />}
          </Field>
        </div>
        )}
        <Field label="Açıklama">
          {(id) => <input id={id} className={inputClass} value={aciklama} onChange={(e) => setAciklama(e.target.value)} />}
        </Field>
        <label className="flex items-center gap-2.5 text-sm text-slate-700">
          <input type="checkbox" className="size-4 rounded border-slate-300 accent-brand-600" checked={varsayilan} onChange={(e) => setVarsayilan(e.target.checked)} />
          Varsayılan kasa yap (işlem formlarında önce bu kasa seçilir)
        </label>
      </div>
    </Modal>
  );
}
