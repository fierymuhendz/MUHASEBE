import { useState } from 'react';
import { TarihInput } from '@/components/TarihInput';
import { KDV_ORANLARI, STOK_TDHP, STOK_TURLERI, STOK_TUR_ETIKET, formatMoney, type StokKart, type StokTur } from '@muhasebe/shared';
import { Modal } from '@/components/Modal';
import { useKirli } from '@/components/useKirli';
import { MoneyInput } from '@/components/MoneyInput';
import { Button, Field, inputClass } from '@/components/form';
import { BoxIcon } from '@/components/icons';
import { BIRIMLER } from '@/data/cariData';
import { useCariStore } from '@/data/cariStore';
import { STOK_TUR_STIL, parseMiktar } from '../stokUi';
import { islemTarihi, yilAraligi } from '@/data/calismaYili';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Düzenlenecek kart; yoksa yeni kart açılır. */
  stok?: StokKart;
  onSaved?: (s: StokKart) => void;
}

export function StokFormModal(props: Props) {
  if (!props.open) return null;
  return <StokFormInner key={props.stok?.id ?? 'yeni'} {...props} />;
}

function StokFormInner({ onClose, stok, onSaved }: Props) {
  const store = useCariStore();
  const [tur, setTur] = useState<StokTur>(stok?.tur ?? 'ticari-mal');
  const [kod, setKod] = useState(stok?.kod ?? store.sonrakiStokKod('ticari-mal'));
  const [kodElle, setKodElle] = useState(false);
  const [f, setF] = useState({
    ad: stok?.ad ?? '',
    birim: stok?.birim ?? 'Adet',
    grup: stok?.grup ?? '',
    barkod: stok?.barkod ?? '',
    kritik: stok?.kritikSeviye?.toString().replace('.', ',') ?? '',
    aciklama: stok?.aciklama ?? '',
    acilisMiktari: '',
    acilisTarihi: islemTarihi(),
  });
  const [kdv, setKdv] = useState(stok?.kdvOrani ?? 20);
  const [alis, setAlis] = useState<number | null>(stok?.alisFiyati ?? null);
  const [satis, setSatis] = useState<number | null>(stok?.satisFiyati ?? null);
  const [acilisMaliyeti, setAcilisMaliyeti] = useState<number | null>(null);
  const [denendi, setDenendi] = useState(false);
  const [hata, setHata] = useState('');
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }));
  const hizmet = tur === 'hizmet';
  const gruplar = [...new Set(store.stoklar.map((s) => s.grup).filter(Boolean) as string[])];

  const kodCakisiyor = store.stoklar.some((s) => s.kod.toLocaleUpperCase('tr-TR') === kod.trim().toLocaleUpperCase('tr-TR') && s.id !== stok?.id);
  const hatalar = {
    kod: (!kod.trim() && 'Kod zorunludur.') || (kodCakisiyor && 'Bu kod başka bir kartta kullanılıyor.'),
    ad: !f.ad.trim() && 'Stok adı zorunludur.',
    satis: satis == null && 'Satış fiyatı girin (0 olabilir).',
  };
  const gecerli = !hatalar.kod && !hatalar.ad && !hatalar.satis;
  const kar = alis && satis ? Math.round(((satis - alis) / alis) * 1000) / 10 : null;

  function turSec(t: StokTur) {
    setTur(t);
    if (!stok && !kodElle) setKod(store.sonrakiStokKod(t));
  }

  function kaydet() {
    setDenendi(true);
    setHata('');
    if (!gecerli) return;
    try {
      const acilis = parseMiktar(f.acilisMiktari);
      const kayit = store.stokKaydet(
        {
          kod,
          ad: f.ad,
          tur,
          birim: f.birim,
          kdvOrani: kdv,
          alisFiyati: alis ?? 0,
          satisFiyati: satis ?? 0,
          barkod: f.barkod,
          grup: f.grup,
          kritikSeviye: f.kritik ? parseMiktar(f.kritik) : undefined,
          aciklama: f.aciklama,
          acilisMiktari: acilis || undefined,
          acilisMaliyeti: acilisMaliyeti ?? undefined,
          acilisTarihi: f.acilisTarihi,
        },
        stok?.id,
      );
      onSaved?.(kayit);
      onClose();
    } catch (e) {
      setHata((e as Error).message);
    }
  }

  const acilisTutar = Math.round(parseMiktar(f.acilisMiktari) * (acilisMaliyeti ?? alis ?? 0));

  const kirli = useKirli([tur, kod, f, kdv, alis, satis, acilisMaliyeti]);

  return (
    <Modal
      kirli={kirli}
      open
      onClose={onClose}
      size="lg"
      title={stok ? 'Stok kartını düzenle' : 'Yeni stok kartı'}
      subtitle={stok ? `${stok.kod} · ${stok.ad}` : 'Ürün, hammadde veya hizmet tanımı'}
      icon={
        <span className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-lime-400 to-green-600 text-white">
          <BoxIcon className="size-5" />
        </span>
      }
      footer={
        <>
          {(hata || (denendi && !gecerli)) && <p className="mr-auto text-xs text-rose-600">{hata || 'Zorunlu alanları kontrol edin.'}</p>}
          <Button variant="secondary" onClick={onClose}>
            Vazgeç
          </Button>
          <Button onClick={kaydet}>{stok ? 'Kaydet' : 'Kartı oluştur'}</Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 kaydir-ipucu" role="radiogroup" aria-label="Stok türü">
          {STOK_TURLERI.map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={tur === t}
              onClick={() => turSec(t)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition ${tur === t ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
            >
              <span className={`size-1.5 rounded-full ${STOK_TUR_STIL[t].dot}`} />
              {STOK_TUR_ETIKET[t]}
            </button>
          ))}
        </div>
        <p className="-mt-3 text-xs text-slate-400">
          {hizmet ? 'Hizmet kartları faturada kullanılır, miktar takibi yapılmaz.' : `Muhasebe hesabı: ${STOK_TDHP[tur]} ${STOK_TUR_ETIKET[tur]}lar · miktar ve değer takibi yapılır.`}
        </p>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Field label="Stok kodu" required error={denendi && hatalar.kod}>
            {(id) => (
              <input
                id={id}
                className={`${inputClass} font-mono uppercase`}
                value={kod}
                onChange={(e) => {
                  setKod(e.target.value);
                  setKodElle(true);
                }}
              />
            )}
          </Field>
          <Field label="Stok adı" required error={denendi && hatalar.ad} className="col-span-2">
            {(id) => <input id={id} className={inputClass} value={f.ad} onChange={set('ad')} placeholder="Örn. Koli 40×30×30" />}
          </Field>
          <Field label="Birim" required>
            {(id) => (
              <select id={id} className={inputClass} value={f.birim} onChange={set('birim')}>
                {BIRIMLER.map((b) => (
                  <option key={b}>{b}</option>
                ))}
              </select>
            )}
          </Field>
          <Field label="KDV oranı" required>
            {(id) => (
              <select id={id} className={inputClass} value={kdv} onChange={(e) => setKdv(Number(e.target.value))}>
                {KDV_ORANLARI.map((k) => (
                  <option key={k} value={k}>
                    %{k}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Grup">
            {(id) => (
              <>
                <input id={id} list="stok-gruplari" className={inputClass} value={f.grup} onChange={set('grup')} placeholder="Örn. Ambalaj" />
                <datalist id="stok-gruplari">
                  {gruplar.map((g) => (
                    <option key={g} value={g} />
                  ))}
                </datalist>
              </>
            )}
          </Field>
          <Field label="Alış fiyatı (KDV hariç)">{(id) => <MoneyInput id={id} value={alis} onChange={setAlis} />}</Field>
          <Field label="Satış fiyatı (KDV hariç)" required error={denendi && hatalar.satis} hint={kar != null ? `Kâr marjı %${kar.toLocaleString('tr-TR')}` : undefined}>
            {(id) => <MoneyInput id={id} value={satis} onChange={setSatis} />}
          </Field>
          <Field label="KDV dahil satış">
            {(id) => <input id={id} readOnly tabIndex={-1} className={`${inputClass} bg-slate-50 text-right tabular-nums`} value={satis != null ? formatMoney(satis + Math.round((satis * kdv) / 100)) : ''} />}
          </Field>
          <Field label="Barkod">{(id) => <input id={id} inputMode="numeric" className={`${inputClass} font-mono`} value={f.barkod} onChange={set('barkod')} />}</Field>
          {!hizmet && (
            <Field label={`Kritik seviye (${f.birim})`} hint="Kalan bu miktarın altına inince uyarı">
              {(id) => <input id={id} inputMode="decimal" className={`${inputClass} text-right`} value={f.kritik} onChange={(e) => setF((s) => ({ ...s, kritik: e.target.value.replace(/[^\d.,]/g, '') }))} />}
            </Field>
          )}
          <Field label="Açıklama" className={hizmet ? 'col-span-1' : 'col-span-2 sm:col-span-1'}>
            {(id) => <input id={id} className={inputClass} value={f.aciklama} onChange={set('aciklama')} />}
          </Field>
        </div>

        {!stok && !hizmet && (
          <fieldset className="rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-200/70 ring-inset">
            <legend className="sr-only">Açılış stoku</legend>
            <p className="mb-3 text-sm font-medium text-slate-700">Açılış stoku (isteğe bağlı)</p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Field label={`Miktar (${f.birim})`}>
                {(id) => <input id={id} inputMode="decimal" className={`${inputClass} text-right`} value={f.acilisMiktari} onChange={(e) => setF((s) => ({ ...s, acilisMiktari: e.target.value.replace(/[^\d.,]/g, '') }))} />}
              </Field>
              <Field label="Birim maliyet" hint="Boşsa alış fiyatı">
                {(id) => <MoneyInput id={id} value={acilisMaliyeti} onChange={setAcilisMaliyeti} />}
              </Field>
              <Field label="Tarih">{(id) => <TarihInput id={id} className={inputClass} {...yilAraligi()} value={f.acilisTarihi} onChange={set('acilisTarihi')} />}</Field>
              <div className="flex flex-col justify-end pb-2 text-right">
                <p className="text-xs text-slate-500">Açılış değeri</p>
                <p className="font-semibold text-slate-900 tabular-nums">{formatMoney(acilisTutar)}</p>
              </div>
            </div>
          </fieldset>
        )}
      </div>
    </Modal>
  );
}
