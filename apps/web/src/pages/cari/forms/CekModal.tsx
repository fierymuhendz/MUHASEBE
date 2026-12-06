import { useState } from 'react';
import { TarihInput } from '@/components/TarihInput';
import { formatMoney } from '@muhasebe/shared';
import { Modal } from '@/components/Modal';
import { MoneyInput } from '@/components/MoneyInput';
import { Button, Field, formatTarih, gunEkle, inputClass } from '@/components/form';
import { CheckIcon } from '@/components/icons';
import { useCariStore } from '@/data/cariStore';
import { IslemSimge, cariAdi } from '../cariUi';
import { BakiyeEtkisi, Segment, type IslemFormProps } from './ortak';
import { islemTarihi, yilAraligi, yilDisiHatasi } from '@/data/calismaYili';
import { useKirli } from '@/components/useKirli';

const BANKALAR = ['Akbank', 'Denizbank', 'Garanti BBVA', 'Halkbank', 'ING', 'İş Bankası', 'QNB', 'TEB', 'Vakıfbank', 'Yapı Kredi', 'Ziraat Bankası'];

/** Cari çek girişi: cariden alınan çek portföye girer, cari alacaklanır. */
/** Düzenlemede çek fişinin mevcut değerleri. */
export interface CekDuzenle {
  tarih: string;
  belgeNo: string;
  aciklama: string;
  cekNo: string;
  banka: string;
  sube?: string;
  hesapNo?: string;
  kesideci: string;
  vadeTarihi: string;
  tutar: number;
  /** Çıkışta: ciro edilen çek (yoksa kendi çekimiz). */
  ciroCekId?: string;
}

export function CekGirisModal({ cari, duzenle, onClose, onSaved }: IslemFormProps & { duzenle?: CekDuzenle }) {
  const store = useCariStore();
  const [tarih, setTarih] = useState(duzenle?.tarih ?? islemTarihi());
  const [belgeNo, setBelgeNo] = useState(() => duzenle?.belgeNo ?? store.sonrakiBelgeNo('cek-giris'));
  const [cekNo, setCekNo] = useState(duzenle?.cekNo ?? '');
  const [banka, setBanka] = useState(duzenle?.banka ?? '');
  const [sube, setSube] = useState(duzenle?.sube ?? '');
  const [hesapNo, setHesapNo] = useState(duzenle?.hesapNo ?? '');
  const [kesideci, setKesideci] = useState(duzenle?.kesideci ?? cariAdi(cari));
  const [vade, setVade] = useState(duzenle?.vadeTarihi ?? gunEkle(islemTarihi(), 30));
  const [tutar, setTutar] = useState<number | null>(duzenle?.tutar ?? null);
  const [aciklama, setAciklama] = useState(duzenle?.aciklama ?? '');
  const [denendi, setDenendi] = useState(false);
  const [kayitHatasi, setKayitHatasi] = useState('');

  const kirli = useKirli({ tarih, belgeNo, cekNo, banka, sube, hesapNo, kesideci, vade, tutar, aciklama });
  const hatalar = {
    // Tarih alanı form dışında olduğundan min/max tarayıcıda zorlanmaz: yıl kontrolü burada yapılır.
    tarih: (/^\d{4}-\d{2}-\d{2}$/.test(tarih) ? yilDisiHatasi(tarih) : 'Geçerli bir tarih girin.') ?? undefined,
    belgeNo: !belgeNo.trim() && 'Bordro no zorunlu.',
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
    try {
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
    } catch (e) {
      setKayitHatasi(e instanceof Error ? e.message : String(e));
      return;
    }
    onSaved(duzenle ? `Çek girişi güncellendi · ${formatMoney(tutar)}` : `Çek girişi kaydedildi · ${formatMoney(tutar)} portföye alındı`);
  }

  return (
    <Modal
      open
      onClose={onClose}
      kirli={kirli}
      size="lg"
      title={duzenle ? 'Cari Çek Girişi · düzenle' : 'Cari Çek Girişi'}
      subtitle={`${cariAdi(cari)} · ${cari.kod} — alınan çek portföye girer`}
      icon={<IslemSimge tur="cek-giris" className="size-10" />}
      footer={
        <>
          {kayitHatasi && <p className="mr-auto text-xs text-rose-600">{kayitHatasi}</p>}
          <Button variant="secondary" onClick={onClose}>
            Vazgeç
          </Button>
          <Button onClick={kaydet}>{duzenle ? 'Değişiklikleri kaydet' : 'Çeki portföye al'}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Field label="Tarih" required error={denendi && hatalar.tarih}>
            {(id) => <TarihInput id={id} className={inputClass} {...yilAraligi()} value={tarih} onChange={(e) => setTarih(e.target.value)} />}
          </Field>
          <Field label="Bordro no" required error={denendi && hatalar.belgeNo}>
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
            {(id) => <TarihInput id={id} className={inputClass} value={vade} onChange={(e) => setVade(e.target.value)} />}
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
export function CekCikisModal({ cari, cekId: ilkCek, duzenle, onClose, onSaved }: IslemFormProps & { cekId?: string; duzenle?: CekDuzenle }) {
  const store = useCariStore();
  const portfoy = store.cekler.filter((c) => c.durum === 'portfoy');
  const [sekil, setSekil] = useState<'ciro' | 'kendi-cekimiz'>(duzenle ? (duzenle.ciroCekId ? 'ciro' : 'kendi-cekimiz') : portfoy.length ? 'ciro' : 'kendi-cekimiz');
  const [tarih, setTarih] = useState(duzenle?.tarih ?? islemTarihi());
  const [belgeNo, setBelgeNo] = useState(() => duzenle?.belgeNo ?? store.sonrakiBelgeNo('cek-cikis'));
  const [cekId, setCekId] = useState<string | null>(duzenle?.ciroCekId ?? ilkCek ?? null);
  const bankaHesaplari = store.bankaHesaplari.filter((h) => h.aktif);
  const [hesap, setHesap] = useState(
    () => (duzenle && !duzenle.ciroCekId ? (bankaHesaplari.find((h) => h.ad.split(' · ')[0] === duzenle.banka)?.ad ?? duzenle.banka) : (bankaHesaplari[0]?.ad ?? '')),
  );
  const [cekNo, setCekNo] = useState(duzenle && !duzenle.ciroCekId ? duzenle.cekNo : '');
  const [vade, setVade] = useState(duzenle && !duzenle.ciroCekId ? duzenle.vadeTarihi : gunEkle(islemTarihi(), 30));
  const [tutar, setTutar] = useState<number | null>(duzenle && !duzenle.ciroCekId ? duzenle.tutar : null);
  const [aciklama, setAciklama] = useState(duzenle?.aciklama ?? '');
  const [denendi, setDenendi] = useState(false);
  const [kayitHatasi, setKayitHatasi] = useState('');

  const seciliCek = portfoy.find((c) => c.id === cekId);
  const etkiTutar = sekil === 'ciro' ? (seciliCek?.tutar ?? null) : tutar;
  const kirli = useKirli({ sekil, tarih, belgeNo, cekId, hesap, cekNo, vade, tutar, aciklama });
  const tarihHatasi = (!/^\d{4}-\d{2}-\d{2}$/.test(tarih) && 'Geçerli bir tarih girin.') || yilDisiHatasi(tarih) || (!belgeNo.trim() && 'Bordro no zorunlu.');
  const hata =
    tarihHatasi ||
    (sekil === 'ciro'
      ? !seciliCek && 'Ciro edilecek çeki seçin.'
      : (!cekNo.trim() && 'Çek no zorunlu.') || (!vade && 'Vade zorunlu.') || ((!tutar || tutar <= 0) && 'Tutar sıfırdan büyük olmalı.'));

  function kaydet() {
    setDenendi(true);
    if (hata) return;
    try {
      if (sekil === 'ciro' && seciliCek) {
        store.cekCikisKaydet({ sekil, cariId: cari.id, tarih, belgeNo: belgeNo.trim(), cekId: seciliCek.id, aciklama: aciklama.trim() });
        onSaved(`Çek ${duzenle ? 'çıkışı güncellendi' : 'ciro edildi'} · ${formatMoney(seciliCek.tutar)}`);
      } else if (sekil === 'kendi-cekimiz' && tutar) {
        const banka = hesap.split(' · ')[0] ?? hesap;
        store.cekCikisKaydet({ sekil, cariId: cari.id, tarih, belgeNo: belgeNo.trim(), cekNo: cekNo.trim(), banka, vadeTarihi: vade, tutar, aciklama: aciklama.trim() });
        onSaved(`Çek çıkışı ${duzenle ? 'güncellendi' : 'kaydedildi'} · ${formatMoney(tutar)}`);
      }
    } catch (e) {
      setKayitHatasi(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      kirli={kirli}
      size="lg"
      title={duzenle ? 'Cari Çek Çıkışı · düzenle' : 'Cari Çek Çıkışı'}
      subtitle={`${cariAdi(cari)} · ${cari.kod}`}
      icon={<IslemSimge tur="cek-cikis" className="size-10" />}
      footer={
        <>
          {((denendi && hata) || kayitHatasi) && <p className="mr-auto text-xs text-rose-600">{(denendi && hata) || kayitHatasi}</p>}
          <Button variant="secondary" onClick={onClose}>
            Vazgeç
          </Button>
          <Button onClick={kaydet}>{duzenle ? 'Değişiklikleri kaydet' : sekil === 'ciro' ? 'Çeki ciro et' : 'Çeki ver'}</Button>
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
            {(id) => <TarihInput id={id} className={inputClass} {...yilAraligi()} value={tarih} onChange={(e) => setTarih(e.target.value)} />}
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
              {(id) => <TarihInput id={id} className={inputClass} value={vade} onChange={(e) => setVade(e.target.value)} />}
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
