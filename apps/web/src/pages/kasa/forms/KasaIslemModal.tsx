import { useState } from 'react';
import { TarihInput } from '@/components/TarihInput';
import { KASA_ISLEM_ETIKET, KASA_ISLEM_HESAP, KASA_ISLEM_YON, formatMoney, type Cek, type KasaIslemTuru } from '@muhasebe/shared';
import { Modal } from '@/components/Modal';
import { useKirli } from '@/components/useKirli';
import { MoneyInput } from '@/components/MoneyInput';
import { Button, Field, formatTarih, inputClass } from '@/components/form';
import { BankIcon, CheckIcon } from '@/components/icons';
import { useCariStore } from '@/data/cariStore';
import { useBelgeAlani } from '@/components/belge/belgeAlani';
import { cariAdi } from '../../cari/cariUi';
import { CariSecici } from '../../cari/forms/CariSecici';
import { BakiyeEtkisi } from '../../cari/forms/ortak';
import { KasaIslemSimge } from '../kasaUi';
import { islemTarihi, yilAraligi } from '@/data/calismaYili';

/** Kasadan başlatılabilen işlemler (perakende satırları faturadan gelir). */
export type KasaIslem = Exclude<KasaIslemTuru, 'devir' | 'perakende-satis' | 'perakende-iade' | 'diger-giris' | 'diger-cikis'>;

interface Props {
  tur: KasaIslem;
  kasaId: string;
  /** Çek tahsilatı/ödemesinde önceden seçili çek (Çek sayfasından açılınca). */
  cekId?: string;
  /** Düzenleme: mevcut işlemin değerleri (form dolu açılır). */
  duzenle?: { tarih: string; belgeNo: string; cariId?: string; bankaHesapId?: string; tutar: number; aciklama: string };
  onClose: () => void;
  onSaved: (mesaj: string) => void;
}

const ALT_BASLIK: Record<KasaIslem, string> = {
  'cari-tahsilat': 'Cariden nakit tahsilat · kasaya giriş, cari ekstresine tahsilat fişi',
  'cari-odeme': 'Cariye nakit ödeme · kasadan çıkış, cari ekstresine ödeme fişi',
  'bankaya-yatirilan': 'Kasadaki nakit banka hesabına yatırılır',
  'bankadan-cekilen': 'Banka hesabından nakit çekilip kasaya konur',
  'cek-tahsilat': 'Portföydeki alınan çek nakit olarak tahsil edilir',
  'cek-odeme': 'Verdiğimiz kendi çekimiz vadesinde kasadan ödenir',
};

const KAYDET_ETIKET: Record<KasaIslem, string> = {
  'cari-tahsilat': 'Tahsilatı kaydet',
  'cari-odeme': 'Ödemeyi kaydet',
  'bankaya-yatirilan': 'Bankaya yatır',
  'bankadan-cekilen': 'Bankadan çek',
  'cek-tahsilat': 'Çeki tahsil et',
  'cek-odeme': 'Çeki öde',
};

/** Kasa işlem fişi: cari tahsilat/ödeme, bankaya yatırılan/bankadan çekilen, çek tahsilatı/ödemesi. */
export function KasaIslemModal({ tur, kasaId: ilkKasa, cekId: ilkCek, duzenle, onClose, onSaved }: Props) {
  const store = useCariStore();
  const aktifKasalar = store.kasalar.filter((k) => k.aktif);
  const [kasaId, setKasaId] = useState(ilkKasa);
  const [tarih, setTarih] = useState(duzenle?.tarih ?? islemTarihi());
  const [belgeNo, setBelgeNo] = useState(() => duzenle?.belgeNo ?? store.sonrakiKasaBelgeNo(tur));
  const [cariId, setCariId] = useState<string | null>(duzenle?.cariId ?? null);
  const aktifBankalar = store.bankaHesaplari.filter((b) => b.aktif);
  const [bankaId, setBankaId] = useState(duzenle?.bankaHesapId ?? store.varsayilanBanka?.id ?? '');
  const [cekId, setCekId] = useState<string | null>(ilkCek ?? null);
  const [tutar, setTutar] = useState<number | null>(duzenle?.tutar ?? null);
  const [aciklama, setAciklama] = useState(duzenle?.aciklama ?? '');
  const [denendi, setDenendi] = useState(false);
  const [kayitHatasi, setKayitHatasi] = useState('');

  const cariIslem = tur === 'cari-tahsilat' || tur === 'cari-odeme';
  const bankaIslem = tur === 'bankaya-yatirilan' || tur === 'bankadan-cekilen';
  const cekIslem = tur === 'cek-tahsilat' || tur === 'cek-odeme';

  const uygunCekler: Cek[] = store.cekler
    .filter((c) => (tur === 'cek-tahsilat' ? c.durum === 'portfoy' && !c.kendiCekimiz : c.durum === 'verildi' && c.kendiCekimiz))
    .sort((a, b) => a.vadeTarihi.localeCompare(b.vadeTarihi));
  const seciliCek = uygunCekler.find((c) => c.id === cekId);
  const cari = store.cariById(cariId ?? undefined);

  const belge = useBelgeAlani([
    bankaIslem ? { tur: 'dekont', etiket: 'Banka dekontu / fiş görüntüsü' } : { tur: 'makbuz', etiket: `${KASA_ISLEM_ETIKET[tur]} fişi / makbuz görüntüsü` },
  ]);

  const islemTutar = cekIslem ? (seciliCek?.tutar ?? null) : tutar;
  const yon = KASA_ISLEM_YON[tur];
  const mevcut = store.kasaBakiyesi(kasaId);
  const sonra = mevcut + (yon === 'giris' ? 1 : -1) * (islemTutar ?? 0);

  const hata =
    (cariIslem && !cari && 'Cari kart seçin.') ||
    (bankaIslem && !bankaId && 'Banka hesabı seçin.') ||
    (cekIslem && !seciliCek && 'Çek seçin.') ||
    (!cekIslem && (!tutar || tutar <= 0) && 'Tutar sıfırdan büyük olmalı.') ||
    (!belgeNo.trim() && 'Belge no zorunlu.') ||
    (!tarih && 'Tarih zorunlu.') ||
    (tur === 'bankadan-cekilen' && !!tutar && tutar > store.bankaBakiyesi(bankaId) && `Banka bakiyesi yetersiz (mevcut ${formatMoney(store.bankaBakiyesi(bankaId))}).`) ||
    (sonra < 0 && `Kasa bakiyesi yetersiz (mevcut ${formatMoney(mevcut)}). Kasa eksi bakiye veremez.`) ||
    '';

  async function kaydet() {
    setDenendi(true);
    setKayitHatasi('');
    if (hata) return;
    const ortak = { kasaId, tarih, belgeNo: belgeNo.trim(), aciklama: aciklama.trim() };
    try {
      await belge.kaydet(() => {
        if (cariIslem && cari && tutar) store.kasaCariIslemKaydet({ ...ortak, tur, cariId: cari.id, tutar });
        else if (bankaIslem && tutar) store.kasaBankaIslemKaydet({ ...ortak, tur, bankaHesapId: bankaId, tutar });
        else if (cekIslem && seciliCek) store.kasaCekIslemKaydet({ ...ortak, tur, cekId: seciliCek.id });
      });
    } catch (e) {
      setKayitHatasi(e instanceof Error ? e.message : String(e));
      return;
    }
    onSaved(`${KASA_ISLEM_ETIKET[tur]} ${duzenle ? 'güncellendi' : 'kaydedildi'} · ${formatMoney(islemTutar ?? 0)}`);
  }

  const hesap = KASA_ISLEM_HESAP[tur];
  const gosterilenHata = (denendi && hata) || kayitHatasi;

  const kirli = useKirli([kasaId, tarih, belgeNo, cariId, bankaId, cekId, tutar, aciklama]);

  return (
    <Modal
      kirli={kirli}
      open
      onClose={onClose}
      size={cekIslem || cariIslem ? 'lg' : 'md'}
      title={duzenle ? `${KASA_ISLEM_ETIKET[tur]} · düzenle` : KASA_ISLEM_ETIKET[tur]}
      subtitle={ALT_BASLIK[tur]}
      icon={<KasaIslemSimge tur={tur} className="size-10" />}
      footer={
        <>
          {gosterilenHata && <p className="mr-auto text-xs text-rose-600">{gosterilenHata}</p>}
          <Button variant="secondary" onClick={onClose}>
            Vazgeç
          </Button>
          <Button onClick={kaydet}>{duzenle ? 'Değişiklikleri kaydet' : KAYDET_ETIKET[tur]}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Field label="Kasa" required className="col-span-2 sm:col-span-1">
            {(id) => (
              <select id={id} className={inputClass} value={kasaId} onChange={(e) => setKasaId(e.target.value)} disabled={aktifKasalar.length < 2}>
                {aktifKasalar.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.ad}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Tarih" required>
            {(id) => <TarihInput id={id} className={inputClass} {...yilAraligi()} value={tarih} onChange={(e) => setTarih(e.target.value)} />}
          </Field>
          <Field label="Belge no" required>
            {(id) => <input id={id} className={`${inputClass} font-mono`} value={belgeNo} onChange={(e) => setBelgeNo(e.target.value)} />}
          </Field>
        </div>

        {cariIslem && (
          <div>
            <p className="mb-1.5 text-xs font-medium text-slate-600">
              Cari kart<span className="ml-0.5 text-rose-500">*</span>
            </p>
            <CariSecici seciliId={cariId} onSelect={setCariId} />
          </div>
        )}

        {bankaIslem && (
          <fieldset>
            <legend className="mb-1.5 text-xs font-medium text-slate-600">
              {tur === 'bankaya-yatirilan' ? 'Yatırılacak banka hesabı' : 'Çekilecek banka hesabı'}
              <span className="ml-0.5 text-rose-500">*</span>
            </legend>
            <ul className="space-y-2" role="radiogroup" aria-label="Banka hesabı">
              {aktifBankalar.map((b) => {
                const secili = b.id === bankaId;
                return (
                  <li key={b.id}>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={secili}
                      onClick={() => setBankaId(b.id)}
                      className={`flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left transition ${
                        secili ? 'border-brand-500 bg-brand-50/60 ring-4 ring-brand-500/10' : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-600">
                        <BankIcon className="size-[18px]" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-slate-900">
                          {b.banka}
                          {b.sube ? ` · ${b.sube}` : ''}
                        </span>
                        <span className="block truncate font-mono text-xs text-slate-500">{b.iban || b.hesapNo || b.kod}</span>
                      </span>
                      <span className="text-right text-xs text-slate-500">
                        Bakiye
                        <span className="block text-sm font-semibold text-slate-900 tabular-nums">{formatMoney(store.bankaBakiyesi(b.id))}</span>
                      </span>
                      <span className={`grid size-5 shrink-0 place-items-center rounded-full ${secili ? 'bg-brand-600 text-white' : 'ring-1 ring-slate-300'}`}>
                        {secili && <CheckIcon className="size-3.5" />}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="mt-1.5 text-xs text-slate-400">İşlem seçilen banka hesabının hareketlerine de aynı belge no ile yazılır.</p>
          </fieldset>
        )}

        {cekIslem &&
          (uygunCekler.length === 0 ? (
            <p className="rounded-xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
              {tur === 'cek-tahsilat' ? 'Portföyde tahsil edilebilecek alınan çek yok.' : 'Ödenmeyi bekleyen kendi çekimiz yok.'}
            </p>
          ) : (
            <fieldset>
              <legend className="mb-2 text-xs font-medium text-slate-600">{tur === 'cek-tahsilat' ? 'Portföydeki alınan çekler' : 'Verilen, ödenmemiş kendi çeklerimiz'}</legend>
              <ul className="space-y-2" role="radiogroup" aria-label="Çekler">
                {uygunCekler.map((c) => {
                  const secili = c.id === cekId;
                  const ilgili = store.cariById(tur === 'cek-tahsilat' ? c.alinanCariId : c.verilenCariId);
                  const vadesiGeldi = c.vadeTarihi <= tarih;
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
                            {ilgili ? ` · ${tur === 'cek-tahsilat' ? 'Alındığı' : 'Verildiği'} cari: ${cariAdi(ilgili)}` : ''}
                          </span>
                        </span>
                        <span className="text-right">
                          <span className="block text-sm font-semibold text-slate-900 tabular-nums">{formatMoney(c.tutar)}</span>
                          <span className={`block text-xs ${vadesiGeldi ? 'font-medium text-amber-600' : 'text-slate-500'}`}>
                            Vade {formatTarih(c.vadeTarihi)}
                            {vadesiGeldi ? ' · geldi' : ''}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </fieldset>
          ))}

        {!cekIslem && (
          <Field label="Tutar" required error={denendi && (!tutar || tutar <= 0) && 'Tutar sıfırdan büyük olmalı.'}>
            {(id) => <MoneyInput id={id} value={tutar} onChange={setTutar} className="text-base font-semibold" />}
          </Field>
        )}

        <Field label="Açıklama">
          {(id) => <input id={id} className={inputClass} value={aciklama} onChange={(e) => setAciklama(e.target.value)} placeholder="Boş bırakılırsa otomatik oluşturulur" />}
        </Field>

        {/* Kasa etkisi */}
        <div className="grid grid-cols-3 divide-x divide-slate-200/70 rounded-2xl bg-slate-50 text-center ring-1 ring-slate-200/70 ring-inset">
          <div className="px-2 py-3">
            <p className="text-xs font-medium text-slate-500">Kasa bakiyesi</p>
            <p className="mt-0.5 text-sm font-semibold text-slate-900 tabular-nums">{formatMoney(mevcut)}</p>
          </div>
          <div className="px-2 py-3">
            <p className="text-xs font-medium text-slate-500">{yon === 'giris' ? 'Kasaya giriş' : 'Kasadan çıkış'}</p>
            <p className={`mt-0.5 text-sm font-semibold tabular-nums ${yon === 'giris' ? 'text-emerald-700' : 'text-rose-700'}`}>
              {yon === 'giris' ? '+' : '−'} {formatMoney(islemTutar ?? 0)}
            </p>
          </div>
          <div className="px-2 py-3">
            <p className="text-xs font-medium text-slate-500">İşlem sonrası</p>
            <p className={`mt-0.5 text-sm font-semibold tabular-nums ${sonra < 0 ? 'text-rose-700' : 'text-slate-900'}`}>{formatMoney(sonra)}</p>
          </div>
        </div>
        {cariIslem && cari && <BakiyeEtkisi cari={cari} tur={tur === 'cari-tahsilat' ? 'tahsilat' : 'odeme'} tutar={tutar} />}
        {belge.alan}
        <p className="text-center text-xs text-slate-400">
          Muhasebe kaydı: <span className="font-medium text-slate-500">{hesap.borc}</span> (B) / <span className="font-medium text-slate-500">{hesap.alacak}</span> (A)
        </p>
      </div>
    </Modal>
  );
}
