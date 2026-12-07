import { useState } from 'react';
import { TarihInput } from '@/components/TarihInput';
import { formatMoney, ibanBicimle, ibanBos, ibanGecerli, ibanTemizle, type BankaHesabi } from '@muhasebe/shared';
import { Modal } from '@/components/Modal';
import { MoneyInput } from '@/components/MoneyInput';
import { Button, Field, inputClass } from '@/components/form';
import { BankIcon } from '@/components/icons';
import { useCariStore } from '@/data/cariStore';
import { islemTarihi, yilAraligi } from '@/data/calismaYili';

const BANKALAR = ['Akbank', 'Garanti BBVA', 'Halkbank', 'ING', 'İş Bankası', 'QNB', 'Vakıfbank', 'Yapı Kredi', 'Ziraat Bankası', 'Denizbank', 'TEB', 'Kuveyt Türk'];

/** Yeni banka hesabı ya da düzenleme (`duzenle`). Açılış bakiyesi girilirse devir hareketi oluşur. */
export function BankaHesapFormModal({ duzenle, onClose, onSaved }: { duzenle?: BankaHesabi; onClose: () => void; onSaved: (hesap: BankaHesabi, mesaj: string) => void }) {
  const store = useCariStore();
  const [kod, setKod] = useState(() => duzenle?.kod ?? store.sonrakiBankaKod());
  const [banka, setBanka] = useState(duzenle?.banka ?? '');
  const [sube, setSube] = useState(duzenle?.sube ?? '');
  const [hesapNo, setHesapNo] = useState(duzenle?.hesapNo ?? '');
  const [iban, setIban] = useState(duzenle ? (duzenle.iban ?? '') : 'TR');
  const [aciklama, setAciklama] = useState(duzenle?.aciklama ?? '');
  const [acilis, setAcilis] = useState<number | null>(null);
  const [acilisTarihi, setAcilisTarihi] = useState(islemTarihi());
  const [varsayilan, setVarsayilan] = useState(duzenle?.varsayilan ?? false);
  const [denendi, setDenendi] = useState(false);
  const [kayitHatasi, setKayitHatasi] = useState('');

  // IBAN isteğe bağlı: boş (ya da yalnızca "TR") bırakılabilir; bir şey yazıldıysa geçerli olmalı.
  const ibanYok = ibanBos(iban);
  const ibanHata = ibanYok
    ? ''
    : !ibanTemizle(iban).startsWith('TR')
      ? 'IBAN "TR" ile başlamalı.'
      : ibanTemizle(iban).length !== 26
        ? 'IBAN TR + 24 haneden oluşur.'
        : !ibanGecerli(iban)
          ? 'IBAN kontrol hanesi hatalı.'
          : '';
  const hata = !kod.trim() ? 'Hesap kodu zorunlu.' : !banka.trim() ? 'Banka adı zorunlu.' : ibanHata || (acilis != null && acilis < 0 ? 'Açılış bakiyesi eksi olamaz.' : '');

  function kaydet() {
    setDenendi(true);
    setKayitHatasi('');
    if (hata) return;
    try {
      if (duzenle) {
        const g = store.bankaHesabiGuncelle(duzenle.id, { kod: kod.trim(), banka, sube, hesapNo, iban, aciklama: aciklama.trim() || undefined, varsayilan });
        onSaved(g, `${g.ad} hesabı güncellendi`);
        return;
      }
      const h = store.bankaHesabiKaydet({ kod: kod.trim(), banka, sube, hesapNo, iban, aciklama: aciklama.trim() || undefined, acilisBakiyesi: acilis ?? 0, acilisTarihi, varsayilan });
      onSaved(h, `${h.ad} hesabı eklendi${acilis ? ` · açılış ${formatMoney(acilis)}` : ''}`);
    } catch (e) {
      setKayitHatasi(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={duzenle ? 'Banka hesabını düzenle' : 'Yeni banka hesabı'}
      subtitle="Vadesiz TL hesabı"
      icon={
        <span className="grid size-10 place-items-center rounded-xl bg-sky-50 text-sky-600">
          <BankIcon className="size-5" />
        </span>
      }
      footer={
        <>
          {((denendi && hata) || kayitHatasi) && <p className="mr-auto text-xs text-rose-600">{(denendi && hata) || kayitHatasi}</p>}
          <Button variant="secondary" onClick={onClose}>
            Vazgeç
          </Button>
          <Button onClick={kaydet}>{duzenle ? 'Değişiklikleri kaydet' : 'Hesabı ekle'}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-3">
          <Field label="Kod" required>
            {(id) => <input id={id} className={`${inputClass} font-mono`} value={kod} onChange={(e) => setKod(e.target.value)} />}
          </Field>
          <Field label="Banka" required className="col-span-2" error={denendi && !banka.trim() && 'Banka adı zorunlu.'}>
            {(id) => (
              <>
                <input id={id} list="banka-listesi" className={inputClass} value={banka} onChange={(e) => setBanka(e.target.value)} placeholder="Örn. Yapı Kredi" />
                <datalist id="banka-listesi">
                  {BANKALAR.map((b) => (
                    <option key={b} value={b} />
                  ))}
                </datalist>
              </>
            )}
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Şube">
            {(id) => <input id={id} className={inputClass} value={sube} onChange={(e) => setSube(e.target.value)} placeholder="Örn. Levent" />}
          </Field>
          <Field label="Hesap no">
            {(id) => <input id={id} inputMode="numeric" className={`${inputClass} font-mono`} value={hesapNo} onChange={(e) => setHesapNo(e.target.value)} />}
          </Field>
        </div>
        <Field label="IBAN" error={denendi && ibanHata} hint={ibanYok ? 'İsteğe bağlı · boş bırakılabilir' : ibanGecerli(iban) ? 'Geçerli IBAN' : undefined}>
          {(id) => (
            <input
              id={id}
              className={`${inputClass} font-mono tracking-wide`}
              value={iban}
              inputMode="text"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              maxLength={32}
              onChange={(e) => setIban(e.target.value.toUpperCase())}
              onBlur={() => setIban((v) => (ibanBos(v) ? v.trim() : ibanBicimle(v)))}
              placeholder="TR00 0000 0000 0000 0000 0000 00"
            />
          )}
        </Field>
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
          Varsayılan hesap yap (işlem formlarında önce bu hesap seçilir)
        </label>
      </div>
    </Modal>
  );
}
