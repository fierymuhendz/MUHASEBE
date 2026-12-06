import { useMemo, useState } from 'react';
import { TarihInput } from '@/components/TarihInput';
import {
  BANKA_ISLEM_HESAP,
  BANKA_MASRAF_ETIKET,
  BANKA_MASRAF_HESAP,
  BANKA_MASRAF_TURLERI,
  BSMV_ORANI,
  BSMV_UYGULANIR,
  bsmvHesapla,
  formatMoney,
  type BankaIslemTuru,
  type BankaMasrafTuru,
} from '@muhasebe/shared';
import { Modal } from '@/components/Modal';
import { useKirli } from '@/components/useKirli';
import { MoneyInput } from '@/components/MoneyInput';
import { Button, Field, inputClass } from '@/components/form';
import { useCariStore, type BankaBelgeTuru } from '@/data/cariStore';
import { useBelgeAlani } from '@/components/belge/belgeAlani';
import { cariAdi } from '../../cari/cariUi';
import { CariSecici } from '../../cari/forms/CariSecici';
import { BakiyeEtkisi } from '../../cari/forms/ortak';
import { BankaIslemSimge } from '../bankaUi';
import { islemTarihi, yilAraligi } from '@/data/calismaYili';

export type BankaIslem = BankaBelgeTuru;

const BASLIK: Record<BankaIslem, string> = {
  'para-yatirma': 'Para Yatırma',
  'para-cekme': 'Para Çekme',
  virman: 'Hesaplar Arası Virman',
  'gelen-havale': 'Gelen Havale/EFT',
  'giden-havale': 'Giden Havale/EFT',
  masraf: 'Banka Masrafı / Komisyon',
};

const ALT_BASLIK: Record<BankaIslem, string> = {
  'para-yatirma': 'Kasadaki nakit hesaba yatırılır · kasada "Bankaya Yatırılan" olarak da görünür',
  'para-cekme': 'Hesaptan nakit çekilip kasaya konur · kasada "Bankadan Çekilen" olarak da görünür',
  virman: 'Kendi banka hesaplarımız arasında para transferi',
  'gelen-havale': 'Cariden gelen havale/EFT · cari ekstresine tahsilat fişi',
  'giden-havale': 'Cariye gönderilen havale/EFT · cari ekstresine ödeme fişi',
  masraf: 'Hesaptan kesilen ücret, komisyon, BSMV veya faiz',
};

const KAYDET: Record<BankaIslem, string> = {
  'para-yatirma': 'Parayı yatır',
  'para-cekme': 'Parayı çek',
  virman: 'Virmanı kaydet',
  'gelen-havale': 'Havaleyi kaydet',
  'giden-havale': 'Havaleyi gönder',
  masraf: 'Masrafı kaydet',
};

const SIMGE: Record<BankaIslem, BankaIslemTuru> = {
  'para-yatirma': 'para-yatirma',
  'para-cekme': 'para-cekme',
  virman: 'virman-giden',
  'gelen-havale': 'gelen-havale',
  'giden-havale': 'giden-havale',
  masraf: 'masraf',
};

interface Props {
  tur: BankaIslem;
  /** Ön seçili banka hesabı; verilmezse ilk aktif hesap. */
  bankaHesapId?: string;
  /** Cari kartından açıldığında sabit cari (havalede cari seçici gizlenir). */
  cariId?: string;
  /** Düzenleme: mevcut işlemin değerleri (form dolu açılır). */
  duzenle?: {
    tarih: string;
    belgeNo: string;
    tutar: number;
    aciklama: string;
    kasaId?: string;
    hedefBankaHesapId?: string;
    cariId?: string;
    masraf?: number;
    bsmv: boolean;
    masrafTuru?: BankaMasrafTuru;
  };
  onClose: () => void;
  onSaved: (mesaj: string) => void;
}

/** Banka işlem fişi: para yatırma/çekme (kasa), virman, gelen/giden havale (cari), masraf/komisyon. */
export function BankaIslemModal({ tur, bankaHesapId, cariId: sabitCariId, duzenle, onClose, onSaved }: Props) {
  const store = useCariStore();
  const hesaplar = store.bankaHesaplari.filter((b) => b.aktif);
  const ilkHesap = bankaHesapId ?? hesaplar[0]?.id ?? '';
  const kasalar = store.kasalar.filter((k) => k.aktif);
  // Bakiyeler hareketler değişince bir kez hesaplanır (her tuş vuruşunda yeniden taranmaz).
  const bankaBakiyeleri = useMemo(() => new Map(store.bankaHesaplari.map((b) => [b.id, store.bankaBakiyesi(b.id)])), [store.bankaHesaplari, store.bankaHareketleri]); // eslint-disable-line react-hooks/exhaustive-deps
  const kasaBakiyeleri = useMemo(() => new Map(store.kasalar.map((k) => [k.id, store.kasaBakiyesi(k.id)])), [store.kasalar, store.kasaHareketleri]); // eslint-disable-line react-hooks/exhaustive-deps
  const [hesapId, setHesapId] = useState(ilkHesap);
  const [hedefId, setHedefId] = useState(() => duzenle?.hedefBankaHesapId ?? hesaplar.find((b) => b.id !== ilkHesap)?.id ?? '');
  const [kasaId, setKasaId] = useState(duzenle?.kasaId ?? store.varsayilanKasa?.id ?? '');
  const [cariId, setCariId] = useState<string | null>(sabitCariId ?? duzenle?.cariId ?? null);
  const [masrafTuru, setMasrafTuru] = useState<BankaMasrafTuru>(duzenle?.masrafTuru ?? 'havale-eft');
  const [tarih, setTarih] = useState(duzenle?.tarih ?? islemTarihi());
  const [belgeNo, setBelgeNo] = useState(() => duzenle?.belgeNo ?? store.sonrakiBankaBelgeNo(tur));
  const [tutar, setTutar] = useState<number | null>(duzenle?.tutar ?? null);
  const [masraf, setMasraf] = useState<number | null>(duzenle?.masraf ?? null);
  const [bsmv, setBsmv] = useState(duzenle?.bsmv ?? true);
  const [aciklama, setAciklama] = useState(duzenle?.aciklama ?? '');
  const [denendi, setDenendi] = useState(false);
  const [kayitHatasi, setKayitHatasi] = useState('');
  const belge = useBelgeAlani([{ tur: 'dekont', etiket: 'Banka dekontu görüntüsü / dosyası' }]);

  const kasaIslem = tur === 'para-yatirma' || tur === 'para-cekme';
  const havale = tur === 'gelen-havale' || tur === 'giden-havale';
  const masrafli = tur === 'virman' || tur === 'giden-havale';
  const hesap = store.bankaById(hesapId);
  const hedef = store.bankaById(hedefId);
  const cari = store.cariById(cariId ?? undefined);
  const kasa = store.kasaById(kasaId);

  // Hesaptan çıkan toplam (ana tutar + ek masraf + BSMV)
  const t = tutar ?? 0;
  const bsmvUygun = tur === 'masraf' ? BSMV_UYGULANIR[masrafTuru] : masrafli && !!masraf;
  const ekMasraf = masrafli ? (masraf ?? 0) : 0;
  const vergi = bsmv && bsmvUygun ? bsmvHesapla(tur === 'masraf' ? t : ekMasraf) : 0;
  const giris = tur === 'para-yatirma' || tur === 'gelen-havale';
  const hesapFark = giris ? t : -(t + ekMasraf + vergi);
  const mevcut = bankaBakiyeleri.get(hesapId) ?? 0;
  const sonra = mevcut + hesapFark;
  const kasaMevcut = kasaIslem ? (kasaBakiyeleri.get(kasaId) ?? 0) : 0;
  const kasaSonra = kasaMevcut + (tur === 'para-yatirma' ? -t : t);

  const hata =
    (!hesap && 'Banka hesabı seçin.') ||
    (kasaIslem && !kasa && 'Kasa seçin.') ||
    (tur === 'virman' && (!hedef || hedef.id === hesapId) && 'Farklı bir hedef hesap seçin.') ||
    (havale && !cari && 'Cari kart seçin.') ||
    ((!tutar || tutar <= 0) && 'Tutar sıfırdan büyük olmalı.') ||
    (masraf != null && masraf < 0 && 'Masraf eksi olamaz.') ||
    (!belgeNo.trim() && 'Belge no zorunlu.') ||
    (!tarih && 'Tarih zorunlu.') ||
    (sonra < 0 && `Banka bakiyesi yetersiz (mevcut ${formatMoney(mevcut)}). Vadesiz hesap eksi bakiye veremez.`) ||
    (kasaIslem && kasaSonra < 0 && `Kasa bakiyesi yetersiz (mevcut ${formatMoney(kasaMevcut)}).`) ||
    '';

  async function kaydet() {
    setDenendi(true);
    setKayitHatasi('');
    if (hata || !tutar) return;
    const ortak = { bankaHesapId: hesapId, tarih, belgeNo: belgeNo.trim(), tutar, aciklama: aciklama.trim() };
    try {
      await belge.kaydet(() => {
        if (tur === 'para-yatirma' || tur === 'para-cekme') store.bankaIslemKaydet({ ...ortak, tur, kasaId });
        else if (tur === 'virman') store.bankaIslemKaydet({ ...ortak, tur, hedefBankaHesapId: hedefId, masraf: masraf ?? undefined, bsmv });
        else if (tur === 'gelen-havale' || tur === 'giden-havale') store.bankaIslemKaydet({ ...ortak, tur, cariId: cariId!, masraf: masrafli ? (masraf ?? undefined) : undefined, bsmv });
        else store.bankaIslemKaydet({ ...ortak, tur, masrafTuru, bsmv: bsmv && bsmvUygun });
      });
    } catch (e) {
      setKayitHatasi(e instanceof Error ? e.message : String(e));
      return;
    }
    onSaved(`${BASLIK[tur]} ${duzenle ? 'güncellendi' : 'kaydedildi'} · ${formatMoney(t)}`);
  }

  const hesapSecim = (deger: string, set: (v: string) => void, haric?: string) => (id: string) => (
    <select id={id} className={inputClass} value={deger} onChange={(e) => set(e.target.value)}>
      {hesaplar
        .filter((b) => b.id !== haric)
        .map((b) => (
          <option key={b.id} value={b.id}>
            {b.ad} · {formatMoney(bankaBakiyeleri.get(b.id) ?? 0)}
          </option>
        ))}
    </select>
  );

  const kayit =
    tur === 'masraf'
      ? { borc: BANKA_MASRAF_HESAP[masrafTuru], alacak: '102 Bankalar' }
      : tur === 'virman'
        ? { borc: '102 Bankalar (alan)', alacak: '102 Bankalar (gönderen)' }
        : BANKA_ISLEM_HESAP[tur];
  const gosterilenHata = (denendi && hata) || kayitHatasi;

  const kirli = useKirli([hesapId, hedefId, kasaId, cariId, masrafTuru, tarih, belgeNo, tutar, masraf, bsmv, aciklama]);

  return (
    <Modal
      kirli={kirli}
      open
      onClose={onClose}
      size={havale || tur === 'masraf' ? 'lg' : 'md'}
      title={duzenle ? `${BASLIK[tur]} · düzenle` : BASLIK[tur]}
      subtitle={sabitCariId && cari ? `${cariAdi(cari)} · ${cari.kod} — ${ALT_BASLIK[tur]}` : ALT_BASLIK[tur]}
      icon={<BankaIslemSimge tur={SIMGE[tur]} className="size-10" />}
      footer={
        <>
          {gosterilenHata && <p className="mr-auto text-xs text-rose-600">{gosterilenHata}</p>}
          <Button variant="secondary" onClick={onClose}>
            Vazgeç
          </Button>
          <Button onClick={kaydet}>{duzenle ? 'Değişiklikleri kaydet' : KAYDET[tur]}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label={tur === 'virman' ? 'Gönderen hesap' : tur === 'gelen-havale' ? 'Paranın geldiği banka hesabı' : tur === 'giden-havale' ? 'Paranın gönderildiği banka hesabı' : 'Banka hesabı'} required className="col-span-2">
            {hesaplar.length === 0 ? () => <p className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-500">Önce Banka modülünden bir banka hesabı açın.</p> : hesapSecim(hesapId, (v) => {
              setHesapId(v);
              if (v === hedefId) setHedefId(hesaplar.find((b) => b.id !== v)?.id ?? '');
            })}
          </Field>
          {tur === 'virman' && (
            <Field label="Alan hesap" required className="col-span-2" error={denendi && !hedef && 'Hedef hesap seçin.'}>
              {hesaplar.length < 2 ? () => <p className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-500">Virman için en az iki banka hesabı gerekir.</p> : hesapSecim(hedefId, setHedefId, hesapId)}
            </Field>
          )}
          {kasaIslem && (
            <Field label={tur === 'para-yatirma' ? 'Paranın çıktığı kasa' : 'Paranın konduğu kasa'} required className="col-span-2">
              {(id) => (
                <select id={id} className={inputClass} value={kasaId} onChange={(e) => setKasaId(e.target.value)}>
                  {kasalar.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.ad} · {formatMoney(kasaBakiyeleri.get(k.id) ?? 0)}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          )}
          <Field label="Tarih" required>
            {(id) => <TarihInput id={id} className={inputClass} {...yilAraligi()} value={tarih} onChange={(e) => setTarih(e.target.value)} />}
          </Field>
          <Field label="Belge no" required>
            {(id) => <input id={id} autoCapitalize="characters" autoCorrect="off" spellCheck={false} enterKeyHint="next" className={`${inputClass} font-mono`} value={belgeNo} onChange={(e) => setBelgeNo(e.target.value)} />}
          </Field>
        </div>

        {havale && !sabitCariId && (
          <div>
            <p className="mb-1.5 text-xs font-medium text-slate-600">
              {tur === 'gelen-havale' ? 'Gönderen cari' : 'Alıcı cari'}
              <span className="ml-0.5 text-rose-500">*</span>
            </p>
            <CariSecici seciliId={cariId} onSelect={setCariId} />
          </div>
        )}

        {tur === 'masraf' && (
          <fieldset>
            <legend className="mb-1.5 text-xs font-medium text-slate-600">Masraf türü</legend>
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Masraf türü">
              {BANKA_MASRAF_TURLERI.map((m) => (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={m === masrafTuru}
                  onClick={() => setMasrafTuru(m)}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium ring-1 transition ring-inset ${
                    m === masrafTuru ? 'bg-slate-900 text-white ring-slate-900' : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {BANKA_MASRAF_ETIKET[m]}
                </button>
              ))}
            </div>
          </fieldset>
        )}

        <div className={`grid gap-3 ${masrafli ? 'sm:grid-cols-2' : ''}`}>
          <Field label={tur === 'masraf' ? 'Masraf tutarı' : 'Tutar'} required error={denendi && (!tutar || tutar <= 0) && 'Tutar sıfırdan büyük olmalı.'}>
            {(id) => <MoneyInput id={id} value={tutar} onChange={setTutar} className="text-base font-semibold" />}
          </Field>
          {masrafli && (
            <Field label={tur === 'virman' ? 'Virman ücreti' : 'Havale/EFT ücreti'} hint="Bankanın kestiği ücret, varsa">
              {(id) => <MoneyInput id={id} value={masraf} onChange={setMasraf} />}
            </Field>
          )}
        </div>
        {bsmvUygun && (
          <label className="flex items-center gap-2.5 text-sm text-slate-700">
            <input type="checkbox" className="size-4 rounded border-slate-300 accent-brand-600" checked={bsmv} onChange={(e) => setBsmv(e.target.checked)} />
            %{BSMV_ORANI} BSMV ekle
            {vergi > 0 && <span className="text-xs text-slate-500 tabular-nums">({formatMoney(vergi)})</span>}
          </label>
        )}

        <Field label="Açıklama">
          {(id) => <input id={id} className={inputClass} value={aciklama} onChange={(e) => setAciklama(e.target.value)} placeholder="Boş bırakılırsa otomatik oluşturulur" />}
        </Field>

        {/* Hesap etkisi */}
        <div className="grid grid-cols-3 divide-x divide-slate-200/70 rounded-2xl bg-slate-50 text-center ring-1 ring-slate-200/70 ring-inset">
          <div className="px-2 py-3">
            <p className="truncate text-xs font-medium text-slate-500">{hesap?.banka ?? 'Banka'} bakiyesi</p>
            <p className="mt-0.5 text-sm font-semibold text-slate-900 tabular-nums">{formatMoney(mevcut)}</p>
          </div>
          <div className="px-2 py-3">
            <p className="text-xs font-medium text-slate-500">{giris ? 'Hesaba giriş' : 'Hesaptan çıkış'}</p>
            <p className={`mt-0.5 text-sm font-semibold tabular-nums ${giris ? 'text-emerald-700' : 'text-rose-700'}`}>
              {giris ? '+' : '−'} {formatMoney(Math.abs(hesapFark))}
            </p>
          </div>
          <div className="px-2 py-3">
            <p className="text-xs font-medium text-slate-500">İşlem sonrası</p>
            <p className={`mt-0.5 text-sm font-semibold tabular-nums ${sonra < 0 ? 'text-rose-700' : 'text-slate-900'}`}>{formatMoney(sonra)}</p>
          </div>
        </div>
        {kasaIslem && kasa && (
          <p className="rounded-xl bg-amber-50/70 px-3 py-2 text-center text-xs text-amber-800 ring-1 ring-amber-500/15 ring-inset">
            {kasa.ad}: {formatMoney(kasaMevcut)} → <span className={`font-semibold ${kasaSonra < 0 ? 'text-rose-700' : ''}`}>{formatMoney(kasaSonra)}</span> · kasa defterine aynı belge no ile yazılır
          </p>
        )}
        {tur === 'virman' && hedef && (
          <p className="rounded-xl bg-violet-50/70 px-3 py-2 text-center text-xs text-violet-800 ring-1 ring-violet-500/15 ring-inset">
            {hedef.ad}: {formatMoney(bankaBakiyeleri.get(hedef.id) ?? 0)} → <span className="font-semibold">{formatMoney((bankaBakiyeleri.get(hedef.id) ?? 0) + t)}</span>
          </p>
        )}
        {havale && cari && <BakiyeEtkisi cari={cari} tur={tur === 'gelen-havale' ? 'tahsilat' : 'odeme'} tutar={tutar} />}
        {belge.alan}
        <p className="text-center text-xs text-slate-400">
          Muhasebe kaydı: <span className="font-medium text-slate-500">{kayit.borc}</span> (B) / <span className="font-medium text-slate-500">{kayit.alacak}</span> (A)
          {masrafli && ekMasraf > 0 && <> · ücret: 770 Genel Yönetim Giderleri (B)</>}
        </p>
      </div>
    </Modal>
  );
}
