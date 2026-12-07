import { useState } from 'react';
import { type CariKart, type CariTur } from '@muhasebe/shared';
import { useCariTurleri } from '@/data/cariTurleri';
import { Modal } from '@/components/Modal';
import { useKirli } from '@/components/useKirli';
import { MoneyInput } from '@/components/MoneyInput';
import { Button, Field, bugunISO, inputClass } from '@/components/form';
import { useCariStore } from '@/data/cariStore';
import { turStili } from '../cariUi';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Düzenlenecek kart; yoksa yeni kart açılır. */
  cari?: CariKart;
  onSaved?: (c: CariKart) => void;
  /** Önizleme: kart bilgileri salt okunur gösterilir; "Düzenle" ile düzenlemeye geçilebilir. */
  incele?: boolean;
}

export function CariFormModal(props: Props) {
  if (!props.open) return null;
  // Her açılışta formu temiz başlatmak için anahtar kullan.
  return <CariFormInner key={props.cari?.id ?? 'yeni'} {...props} />;
}

function CariFormInner({ open, onClose, cari, onSaved, incele = false }: Props) {
  const store = useCariStore();
  const [salt, setSalt] = useState(incele && !!cari);
  const cariTurleri = useCariTurleri();
  const ilkTur = cariTurleri.aktifler[0]?.kod ?? 'musteri';
  const [tur, setTur] = useState<CariTur>(cari?.tur ?? ilkTur);
  const [kod, setKod] = useState(cari?.kod ?? store.sonrakiCariKod(ilkTur));
  // Kaldırılmış (pasif) türdeki kart düzenlenirken kendi türü de listede kalır.
  const secilebilir = cariTurleri.hepsi.filter((t) => !t.pasif || t.kod === cari?.tur);
  if (cari && !secilebilir.some((t) => t.kod === cari.tur)) secilebilir.push({ kod: cari.tur, ad: cariTurleri.etiket(cari.tur), onek: '', pasif: true });
  const [kodElle, setKodElle] = useState(false);
  const [kisi, setKisi] = useState(cari ? Boolean(cari.soyad) : true);
  const [f, setF] = useState({
    ad: cari?.ad ?? '',
    soyad: cari?.soyad ?? '',
    vergiNo: cari?.vergiNo ?? '',
    vergiDairesi: cari?.vergiDairesi ?? '',
    telefon: cari?.telefon ?? '',
    eposta: cari?.eposta ?? '',
    il: cari?.il ?? '',
    ilce: cari?.ilce ?? '',
    adres: cari?.adres ?? '',
    vadeGun: cari?.vadeGun?.toString() ?? '',
  });
  const [riskLimiti, setRiskLimiti] = useState<number | null>(cari?.riskLimiti ?? null);
  const [denendi, setDenendi] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }));

  const kodCakisiyor = store.cariler.some((c) => c.kod === kod.trim() && c.id !== cari?.id);
  const hatalar = {
    ad: !f.ad.trim() && (kisi ? 'Ad zorunludur.' : 'Ünvan zorunludur.'),
    soyad: kisi && !f.soyad.trim() && 'Soyad zorunludur.',
    kod: (!kod.trim() && 'Kod zorunludur.') || (kodCakisiyor && 'Bu kod başka bir kartta kullanılıyor.'),
  };
  const gecerli = !hatalar.ad && !hatalar.soyad && !hatalar.kod;

  function turSec(t: CariTur) {
    setTur(t);
    if (!cari && !kodElle) setKod(store.sonrakiCariKod(t));
  }

  function kaydet() {
    if (salt) return;
    setDenendi(true);
    if (!gecerli) return;
    const kayit = store.cariKaydet({
      id: cari?.id,
      kod: kod.trim(),
      tur,
      ad: f.ad.trim(),
      soyad: kisi ? f.soyad.trim() : undefined,
      vergiNo: f.vergiNo.trim() || undefined,
      vergiDairesi: f.vergiDairesi.trim() || undefined,
      telefon: f.telefon.trim() || undefined,
      eposta: f.eposta.trim() || undefined,
      il: f.il.trim() || undefined,
      ilce: f.ilce.trim() || undefined,
      adres: f.adres.trim() || undefined,
      vadeGun: f.vadeGun ? Number(f.vadeGun) : undefined,
      riskLimiti: riskLimiti ?? undefined,
      aktif: cari?.aktif ?? true,
      olusturma: cari?.olusturma ?? bugunISO(),
    });
    onSaved?.(kayit);
    onClose();
  }

  const kirli = useKirli([tur, kod, kisi, f, riskLimiti]);

  return (
    <Modal
      kirli={kirli}
      open={open}
      onClose={onClose}
      size="lg"
      title={salt ? 'Cari kartı · incele' : cari ? 'Cari kartı düzenle' : 'Yeni cari kartı'}
      subtitle={salt ? `${cari?.kod} kodlu kart · yalnızca görüntüleme` : cari ? `${cari.kod} kodlu kart` : 'Kod türünü seçin, kod otomatik verilir.'}
      footer={
        salt ? (
          <>
            <Button variant="secondary" onClick={onClose}>
              Kapat
            </Button>
            <Button onClick={() => setSalt(false)}>Düzenle</Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose}>
              Vazgeç
            </Button>
            <Button onClick={kaydet}>{cari ? 'Değişiklikleri kaydet' : 'Kartı oluştur'}</Button>
          </>
        )
      }
    >
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          kaydet();
        }}
      >
        {/* İnceleme kipinde tüm alanlar kilitli; metin okunaklı kalsın diye koyu renkte. */}
        <fieldset
          disabled={salt}
          className="space-y-5 [&_:is(input,textarea):disabled]:cursor-default [&_:is(input,textarea):disabled]:text-slate-900 [&_button:disabled]:cursor-default"
        >
          <fieldset>
            <legend className="mb-2 text-xs font-medium text-slate-600">Kod türü</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {secilebilir.map(({ kod: t, ad }) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => turSec(t)}
                  aria-pressed={tur === t}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition ${
                    tur === t ? 'border-brand-500 bg-brand-50 text-brand-700 ring-4 ring-brand-500/10' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <span className={`size-2 shrink-0 rounded-full ${turStili(t).dot}`} />
                  <span className="truncate">{ad}</span>
                </button>
              ))}
            </div>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Cari kodu" required error={denendi && hatalar.kod}>
            {(id) => (
              <input
                id={id}
                className={`${inputClass} font-mono`}
                value={kod}
                onChange={(e) => {
                  setKod(e.target.value.toLocaleUpperCase('tr-TR'));
                  setKodElle(true);
                }}
              />
            )}
          </Field>
          <div className="sm:col-span-2">
            <span className="mb-1.5 block text-xs font-medium text-slate-600">Kart tipi</span>
            <div className="inline-flex rounded-xl bg-slate-100 p-1">
              {[
                { v: true, l: 'Gerçek kişi' },
                { v: false, l: 'Firma / genel' },
              ].map((o) => (
                <button
                  key={o.l}
                  type="button"
                  onClick={() => setKisi(o.v)}
                  aria-pressed={kisi === o.v}
                  className={`rounded-xl px-3 py-1.5 text-sm font-medium transition ${kisi === o.v ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}
                >
                  {o.l}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={kisi ? 'Ad' : 'Ünvan / kart adı'} required error={denendi && hatalar.ad} className={kisi ? '' : 'sm:col-span-2'}>
            {(id) => <input id={id} className={inputClass} value={f.ad} onChange={set('ad')} />}
          </Field>
          {kisi && (
            <Field label="Soyad" required error={denendi && hatalar.soyad}>
              {(id) => <input id={id} className={inputClass} value={f.soyad} onChange={set('soyad')} />}
            </Field>
          )}
          <Field label={kisi ? 'TC kimlik no' : 'Vergi no'}>
            {(id) => <input id={id} inputMode="numeric" className={inputClass} value={f.vergiNo} onChange={set('vergiNo')} />}
          </Field>
          <Field label="Vergi dairesi">
            {(id) => <input id={id} className={inputClass} value={f.vergiDairesi} onChange={set('vergiDairesi')} />}
          </Field>
          <Field label="Telefon">
            {(id) => <input id={id} type="tel" autoComplete="tel" className={inputClass} value={f.telefon} onChange={set('telefon')} />}
          </Field>
          <Field label="E-posta">
            {(id) => <input id={id} type="email" autoComplete="email" className={inputClass} value={f.eposta} onChange={set('eposta')} />}
          </Field>
          <Field label="İl">
            {(id) => <input id={id} className={inputClass} value={f.il} onChange={set('il')} />}
          </Field>
          <Field label="İlçe">
            {(id) => <input id={id} className={inputClass} value={f.ilce} onChange={set('ilce')} />}
          </Field>
          <Field label="Adres" className="sm:col-span-2">
            {(id) => <textarea id={id} rows={2} className={inputClass} value={f.adres} onChange={set('adres')} />}
          </Field>
          <Field label="Vade (gün)">
            {(id) => <input id={id} type="number" inputMode="numeric" min={0} className={inputClass} value={f.vadeGun} onChange={set('vadeGun')} />}
          </Field>
          <Field label="Risk limiti">{(id) => <MoneyInput id={id} value={riskLimiti} onChange={setRiskLimiti} />}</Field>
          </div>
        </fieldset>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
