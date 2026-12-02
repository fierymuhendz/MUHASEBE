import { useState } from 'react';
import { formatMoney } from '@muhasebe/shared';
import { Modal } from '@/components/Modal';
import { MoneyInput } from '@/components/MoneyInput';
import { Button, Field, bugunISO, formatTarih, gunEkle, inputClass } from '@/components/form';
import { CheckIcon } from '@/components/icons';
import { KASA_BANKA_HESAPLARI } from '@/data/cariData';
import { useCariStore } from '@/data/cariStore';
import { IslemSimge, cariAdi } from '../cariUi';
import { BakiyeEtkisi, Segment, type IslemFormProps } from './ortak';

const BANKALAR = ['Akbank', 'Denizbank', 'Garanti BBVA', 'Halkbank', 'ING', 'İş Bankası', 'QNB', 'TEB', 'Vakıfbank', 'Yapı Kredi', 'Ziraat Bankası'];

/** Cari çek girişi: cariden alınan çek portföye girer, cari alacaklanır. */
export function CekGirisModal({ cari, onClose, onSaved }: IslemFormProps) {
  const store = useCariStore();
  const [tarih, setTarih] = useState(bugunISO());
  const [belgeNo, setBelgeNo] = useState(() => store.sonrakiBelgeNo('cek-giris'));
  const [cekNo, setCekNo] = useState('');
  const [banka, setBanka] = useState('');
  const [sube, setSube] = useState('');
  const [hesapNo, setHesapNo] = useState('');
  const [kesideci, setKesideci] = useState(cariAdi(cari));
  const [vade, setVade] = useState(gunEkle(bugunISO(), 30));
  const [tutar, setTutar] = useState<number | null>(null);
  const [aciklama, setAciklama] = useState('');
  const [denendi, setDenendi] = useState(false);

  const hatalar = {
    cekNo: !cekNo.trim() && 'Çek no zorunlu.',
    banka: !banka.trim() && 'Banka zorunlu.',
    kesideci: !kesideci.trim() && 'Keşideci zorunlu.',
    vade: !vade && 'Vade zorunlu.',
    tutar: (!tutar || tutar <= 0) && 'Tutar sıfırdan büyük olmalı.',
  };
  const gecerli = Object.values(hatalar).every((h) => !h);

  function kaydet() {
    setDenendi(true);
    if (!gecerli || !tutar) return;
    store.cekGirisKaydet({
      cariId: cari.id,
      tarih,
      belgeNo: belgeNo.trim(),
      cekNo: cekNo.trim(),
      banka: banka.trim(),
      sube: sube.trim() || undefined,
      hesapNo: hesapNo.trim() || undefined,
      kesideci: kesideci.trim(),
      vadeTarihi: vade,
      tutar,
      aciklama: aciklama.trim(),
    });
    onSaved(`Çek girişi kaydedildi · ${formatMoney(tutar)} portföye alındı`);
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="Cari Çek Girişi"
      subtitle={`${cariAdi(cari)} · ${cari.kod} — alınan çek portföye girer`}
      icon={<IslemSimge tur="cek-giris" className="size-10" />}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Vazgeç
          </Button>
          <Button onClick={kaydet}>Çeki portföye al</Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Field label="Tarih" required>
            {(id) => <input id={id} type="date" className={inputClass} value={tarih} onChange={(e) => setTarih(e.target.value)} />}
          </Field>
          <Field label="Bordro no" required>
            {(id) => <input id={id} className={`${inputClass} font-mono`} value={belgeNo} onChange={(e) => setBelgeNo(e.target.value)} />}
          </Field>
          <Field label="Çek no" required error={denendi && hatalar.cekNo}>
            {(id) => <input id={id} className={`${inputClass} font-mono`} value={cekNo} onChange={(e) => setCekNo(e.target.value)} />}
          </Field>
          <Field label="Banka" required error={denendi && hatalar.banka}>
            {(id) => (
              <>
                <input id={id} list="banka-listesi" className={inputClass} value={banka} onChange={(e) => setBanka(e.target.value)} />
                <datalist id="banka-listesi">
                  {BANKALAR.map((b) => (
                    <option key={b} value={b} />
                  ))}
                </datalist>
              </>
            )}
          </Field>
          <Field label="Şube">
            {(id) => <input id={id} className={inputClass} value={sube} onChange={(e) => setSube(e.target.value)} />}
          </Field>
          <Field label="Hesap no">
            {(id) => <input id={id} className={`${inputClass} font-mono`} value={hesapNo} onChange={(e) => setHesapNo(e.target.value)} />}
          </Field>
          <Field label="Keşideci" required error={denendi && hatalar.kesideci} className="col-span-2 sm:col-span-1">
            {(id) => <input id={id} className={inputClass} value={kesideci} onChange={(e) => setKesideci(e.target.value)} />}
          </Field>
          <Field label="Vade tarihi" required error={denendi && hatalar.vade}>
            {(id) => <input id={id} type="date" className={inputClass} value={vade} onChange={(e) => setVade(e.target.value)} />}
          </Field>
          <Field label="Tutar" required error={denendi && hatalar.tutar}>
            {(id) => <MoneyInput id={id} value={tutar} onChange={setTutar} className="font-semibold" />}
          </Field>
        </div>
        <Field label="Açıklama">
          {(id) => <input id={id} className={inputClass} value={aciklama} onChange={(e) => setAciklama(e.target.value)} />}
        </Field>
        <BakiyeEtkisi cari={cari} tur="cek-giris" tutar={tutar} />
      </div>
    </Modal>
  );
}

/** Cari çek çıkışı: kendi çekimizi veririz veya portföydeki çeki ciro ederiz; cari borçlanır. */
export function CekCikisModal({ cari, onClose, onSaved }: IslemFormProps) {
  const store = useCariStore();
  const portfoy = store.cekler.filter((c) => c.durum === 'portfoy');
  const [sekil, setSekil] = useState<'ciro' | 'kendi-cekimiz'>(portfoy.length ? 'ciro' : 'kendi-cekimiz');
  const [tarih, setTarih] = useState(bugunISO());
  const [belgeNo, setBelgeNo] = useState(() => store.sonrakiBelgeNo('cek-cikis'));
  const [cekId, setCekId] = useState<string | null>(null);
  const bankaHesaplari = KASA_BANKA_HESAPLARI.filter((h) => h.tur === 'banka' && !h.id.startsWith('pos'));
  const [hesap, setHesap] = useState(bankaHesaplari[0]?.ad ?? '');
  const [cekNo, setCekNo] = useState('');
  const [vade, setVade] = useState(gunEkle(bugunISO(), 30));
  const [tutar, setTutar] = useState<number | null>(null);
  const [aciklama, setAciklama] = useState('');
  const [denendi, setDenendi] = useState(false);

  const seciliCek = portfoy.find((c) => c.id === cekId);
  const etkiTutar = sekil === 'ciro' ? (seciliCek?.tutar ?? null) : tutar;
  const hata =
    sekil === 'ciro'
      ? !seciliCek && 'Ciro edilecek çeki seçin.'
      : (!cekNo.trim() && 'Çek no zorunlu.') || (!vade && 'Vade zorunlu.') || ((!tutar || tutar <= 0) && 'Tutar sıfırdan büyük olmalı.');

  function kaydet() {
    setDenendi(true);
    if (hata) return;
    if (sekil === 'ciro' && seciliCek) {
      store.cekCikisKaydet({ sekil, cariId: cari.id, tarih, belgeNo: belgeNo.trim(), cekId: seciliCek.id, aciklama: aciklama.trim() });
      onSaved(`Çek ciro edildi · ${formatMoney(seciliCek.tutar)}`);
    } else if (sekil === 'kendi-cekimiz' && tutar) {
      const banka = hesap.split(' · ')[0] ?? hesap;
      store.cekCikisKaydet({ sekil, cariId: cari.id, tarih, belgeNo: belgeNo.trim(), cekNo: cekNo.trim(), banka, vadeTarihi: vade, tutar, aciklama: aciklama.trim() });
      onSaved(`Çek çıkışı kaydedildi · ${formatMoney(tutar)}`);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="Cari Çek Çıkışı"
      subtitle={`${cariAdi(cari)} · ${cari.kod}`}
      icon={<IslemSimge tur="cek-cikis" className="size-10" />}
      footer={
        <>
          {denendi && hata && <p className="mr-auto text-xs text-rose-600">{hata}</p>}
          <Button variant="secondary" onClick={onClose}>
            Vazgeç
          </Button>
          <Button onClick={kaydet}>{sekil === 'ciro' ? 'Çeki ciro et' : 'Çeki ver'}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Segment
          label="Çıkış şekli"
          value={sekil}
          onChange={setSekil}
          options={[
            { value: 'ciro', label: `Portföyden ciro (${portfoy.length})` },
            { value: 'kendi-cekimiz', label: 'Kendi çekimiz' },
          ]}
        />
        <div className="grid grid-cols-2 gap-3">
          <Field label="Tarih" required>
            {(id) => <input id={id} type="date" className={inputClass} value={tarih} onChange={(e) => setTarih(e.target.value)} />}
          </Field>
          <Field label="Bordro no" required>
            {(id) => <input id={id} className={`${inputClass} font-mono`} value={belgeNo} onChange={(e) => setBelgeNo(e.target.value)} />}
          </Field>
        </div>

        {sekil === 'ciro' ? (
          portfoy.length === 0 ? (
            <p className="rounded-xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">Portföyde ciro edilebilecek çek yok.</p>
          ) : (
            <fieldset>
              <legend className="mb-2 text-xs font-medium text-slate-600">Portföydeki çekler</legend>
              <ul className="space-y-2" role="radiogroup" aria-label="Portföydeki çekler">
                {portfoy.map((c) => {
                  const secili = c.id === cekId;
                  const alinan = store.cariById(c.alinanCariId);
                  return (
                    <li key={c.id}>
                      <button
                        type="button"
                        role="radio"
                        aria-checked={secili}
                        onClick={() => setCekId(c.id)}
                        className={`flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left transition ${
                          secili ? 'border-brand-500 bg-brand-50/60 ring-4 ring-brand-500/10' : 'border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <span className={`grid size-5 shrink-0 place-items-center rounded-full ${secili ? 'bg-brand-600 text-white' : 'ring-1 ring-slate-300'}`}>
                          {secili && <CheckIcon className="size-3.5" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium text-slate-900">
                            {c.banka} · <span className="font-mono">No {c.cekNo}</span>
                          </span>
                          <span className="block truncate text-xs text-slate-500">
                            Keşideci: {c.kesideci}
                            {alinan ? ` · Alındığı cari: ${cariAdi(alinan)}` : ''}
                          </span>
                        </span>
                        <span className="text-right">
                          <span className="block text-sm font-semibold text-slate-900 tabular-nums">{formatMoney(c.tutar)}</span>
                          <span className="block text-xs text-slate-500">Vade {formatTarih(c.vadeTarihi)}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </fieldset>
          )
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Banka hesabı" className="col-span-2">
              {(id) => (
                <select id={id} className={inputClass} value={hesap} onChange={(e) => setHesap(e.target.value)}>
                  {bankaHesaplari.map((h) => (
                    <option key={h.id}>{h.ad}</option>
                  ))}
                </select>
              )}
            </Field>
            <Field label="Çek no" required>
              {(id) => <input id={id} className={`${inputClass} font-mono`} value={cekNo} onChange={(e) => setCekNo(e.target.value)} />}
            </Field>
            <Field label="Vade tarihi" required>
              {(id) => <input id={id} type="date" className={inputClass} value={vade} onChange={(e) => setVade(e.target.value)} />}
            </Field>
            <Field label="Tutar" required className="col-span-2">
              {(id) => <MoneyInput id={id} value={tutar} onChange={setTutar} className="font-semibold" />}
            </Field>
          </div>
        )}

        <Field label="Açıklama">
          {(id) => <input id={id} className={inputClass} value={aciklama} onChange={(e) => setAciklama(e.target.value)} />}
        </Field>
        <BakiyeEtkisi cari={cari} tur="cek-cikis" tutar={etkiTutar} />
      </div>
    </Modal>
  );
}
