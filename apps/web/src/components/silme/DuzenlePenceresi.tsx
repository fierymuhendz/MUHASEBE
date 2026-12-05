/**
 * Sağ tık → "Düzenle": kaydın türüne göre o işlemin kendi formunu mevcut değerlerle açar.
 *
 * İşlemler `DuzenlemeKapsami` içinde açılır: form eski işlem yokmuş gibi çalışan depoyu görür, kaydedince
 * eski işlemin tüm bağlı kayıtları (cari, kasa, banka, stok, çek durumu, fatura) yenileriyle değiştirilir.
 * Kartlar (cari, stok, kasa, banka hesabı) kendi düzenleme formlarıyla açılır.
 */
import type { ReactNode } from 'react';
import {
  BANKA_MASRAF_ETIKET,
  CARI_ISLEM_YON,
  formatMoney,
  type BankaHareket,
  type CariHareket,
  type CariKart,
  type Fatura,
  type KasaHareket,
  type SilmeHedefi,
  type StokHareket,
} from '@muhasebe/shared';
import { DuzenlemeKapsami, useCariStore, type CariStore, type State } from '@/data/cariStore';
import { cekBul, cekIslemi } from '@/data/silme';
import { Modal } from '@/components/Modal';
import { Button } from '@/components/form';
import { PencilIcon } from '@/components/icons';
import { AcilisFisiModal } from '@/components/AcilisFisiModal';
import { FaturaModal } from '@/pages/cari/forms/FaturaModal';
import { TahsilatOdemeModal } from '@/pages/cari/forms/TahsilatOdemeModal';
import { DekontModal } from '@/pages/cari/forms/DekontModal';
import { CekCikisModal, CekGirisModal } from '@/pages/cari/forms/CekModal';
import { CariFormModal } from '@/pages/cari/forms/CariFormModal';
import { Bakiye, cariAdi } from '@/pages/cari/cariUi';
import { KasaIslemModal } from '@/pages/kasa/forms/KasaIslemModal';
import { KasaFormModal } from '@/pages/kasa/forms/KasaFormModal';
import { BankaIslemModal } from '@/pages/banka/forms/BankaIslemModal';
import { BankaHesapFormModal } from '@/pages/banka/forms/BankaHesapFormModal';
import { StokDuzeltmeModal } from '@/pages/stok/forms/StokDuzeltmeModal';
import { StokFormModal } from '@/pages/stok/forms/StokFormModal';

/** Kaydın açıldığı ekran; aynı işlem birden çok ekranda görünüyorsa o ekranın formu seçilir. */
export type Ekran = 'cari' | 'kasa' | 'banka' | 'fatura' | 'stok' | 'cek' | 'diger';

interface Props {
  hedef: SilmeHedefi;
  ekran: Ekran;
  onClose: () => void;
  onSaved: (mesaj: string, fatura?: Fatura) => void;
}

export function DuzenlePenceresi({ hedef, ekran, onClose, onSaved }: Props) {
  const store = useCariStore();
  const kart = (m: string) => {
    onSaved(m);
  };

  switch (hedef.tur) {
    case 'cari': {
      const c = store.cariById(hedef.id);
      if (!c) return <Engel mesaj="Cari kart bulunamadı." onClose={onClose} />;
      return <CariFormModal open cari={c} onClose={onClose} onSaved={(x) => kart(`${cariAdi(x)} güncellendi`)} />;
    }
    case 'stok': {
      const s = store.stokById(hedef.id);
      if (!s) return <Engel mesaj="Stok kartı bulunamadı." onClose={onClose} />;
      return <StokFormModal open stok={s} onClose={onClose} onSaved={(x) => kart(`${x.ad} güncellendi`)} />;
    }
    case 'kasa': {
      const k = store.kasaById(hedef.id);
      if (!k) return <Engel mesaj="Kasa bulunamadı." onClose={onClose} />;
      return <KasaFormModal duzenle={k} onClose={onClose} onSaved={(_k, m) => kart(m)} />;
    }
    case 'banka-hesabi': {
      const b = store.bankaById(hedef.id);
      if (!b) return <Engel mesaj="Banka hesabı bulunamadı." onClose={onClose} />;
      return <BankaHesapFormModal duzenle={b} onClose={onClose} onSaved={(_b, m) => kart(m)} />;
    }
    case 'cek': {
      const cek = store.cekler.find((c) => c.id === hedef.id);
      const islemId = cek && cekIslemi(store as unknown as State, cek, hedef.cikis);
      if (!islemId) return <Engel mesaj="Bu çeki oluşturan işlem bulunamadı; çek düzenlenemez." onClose={onClose} />;
      return <IslemDuzenle islemId={islemId} ekran={ekran} onClose={onClose} onSaved={onSaved} />;
    }
    case 'islem':
      return <IslemDuzenle islemId={hedef.islemId} ekran={ekran} onClose={onClose} onSaved={onSaved} />;
  }
}

function IslemDuzenle({ islemId, ekran, onClose, onSaved }: { islemId: string; ekran: Ekran; onClose: () => void; onSaved: Props['onSaved'] }) {
  const store = useCariStore();
  // Form değerleri değiştirilmeden önceki (gerçek) depodan çıkarılır.
  const form = formOlustur(store, islemId, ekran, onClose, onSaved);
  if (typeof form === 'string') return <Engel mesaj={form} onClose={onClose} />;
  return (
    <DuzenlemeKapsami islemId={islemId} engelde={(m) => <Engel mesaj={m} onClose={onClose} />}>
      {form}
    </DuzenlemeKapsami>
  );
}

function Engel({ mesaj, onClose }: { mesaj: string; onClose: () => void }) {
  return (
    <Modal
      open
      onClose={onClose}
      title="Düzenlenemez"
      icon={
        <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-amber-50 text-amber-600">
          <PencilIcon className="size-5" />
        </span>
      }
      footer={
        <Button variant="secondary" onClick={onClose}>
          Kapat
        </Button>
      }
    >
      <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">{mesaj}</p>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* İşlem türüne göre form seçimi                                       */
/* ------------------------------------------------------------------ */

const tutarOf = (h: CariHareket) => h.borc + h.alacak;

/**
 * Otomatik oluşturulmuş açıklama (ör. "Ziraat hesabına virman") düzenleme formuna boş gelir; kayıtta yeni
 * seçimlere göre yeniden oluşur. Aksi halde virmanda alan hesaba da "… hesabına virman" yazılır ya da hesap
 * değiştirildiğinde eski banka adı açıklamada kalır.
 */
const elleGirilen = (aciklama: string, ...otomatik: (string | false | undefined)[]) => (otomatik.includes(aciklama) ? '' : aciklama);

function formOlustur(store: CariStore, islemId: string, ekran: Ekran, onClose: () => void, onSaved: Props['onSaved']): ReactNode | string {
  const cari: CariHareket[] = store.hareketler.filter((h) => h.islemId === islemId);
  const kasa: KasaHareket[] = store.kasaHareketleri.filter((h) => h.islemId === islemId);
  const banka: BankaHareket[] = store.bankaHareketleri.filter((h) => h.islemId === islemId);
  const stok: StokHareket[] = store.stokHareketleri.filter((h) => h.islemId === islemId);
  const fatura = store.faturalar.find((f) => f.islemId === islemId);
  const kaydedildi = (m: string) => onSaved(m);
  const ortak = { onClose, onSaved: kaydedildi };
  const cariOf = (id: string | undefined): CariKart | undefined => store.cariById(id);
  const cariYok = 'Bağlı cari kart bulunamadı.';

  if (!cari.length && !kasa.length && !banka.length && !stok.length && !fatura) return 'Kayıt bulunamadı; silinmiş olabilir.';

  // 1) Fatura (perakende peşin dahil: kasa ve stok satırları faturadan doğar)
  if (fatura) return <FaturaModal tur={fatura.tur} duzenle={fatura} onClose={onClose} onSaved={(m, f) => onSaved(m, f)} />;

  const ilkCari = cari[0];
  const ilkKasa = kasa[0];

  // 2) Açılış / devir fişleri
  if (ilkCari?.islemTuru === 'devir') {
    const c = cariOf(ilkCari.cariId);
    if (!c) return cariYok;
    return <CariAcilisDuzenle cari={c} h={ilkCari} onClose={onClose} onSaved={kaydedildi} />;
  }
  if (ilkKasa?.islemTuru === 'devir') return <KasaAcilisDuzenle h={ilkKasa} onClose={onClose} onSaved={kaydedildi} />;
  if (banka[0]?.islemTuru === 'devir') return <BankaAcilisDuzenle h={banka[0]} onClose={onClose} onSaved={kaydedildi} />;
  if (stok[0] && !cari.length && !kasa.length && !banka.length) {
    const s = stok[0];
    const st = store.stokById(s.stokId);
    if (!st) return 'Bağlı stok kartı bulunamadı.';
    if (stok.length > 1) return 'Birden çok stok kartını kapsayan açılış/devir kaydı düzenlenemez; tek tek silip yeniden girin.';
    if (s.hareketTuru !== 'devir' && s.hareketTuru !== 'sayim-fazlasi' && s.hareketTuru !== 'fire') return 'Bu stok hareketi faturadan doğar; faturayı düzenleyin.';
    return (
      <StokDuzeltmeModal
        stok={st}
        duzenle={{ tur: s.hareketTuru, tarih: s.tarih, belgeNo: s.belgeNo, miktar: s.miktar, birimMaliyet: s.birimFiyat, aciklama: s.aciklama }}
        {...ortak}
      />
    );
  }

  // 3) Çek işlemleri
  if (ilkCari?.islemTuru === 'cek-giris' || ilkCari?.islemTuru === 'cek-cikis') {
    const c = cariOf(ilkCari.cariId);
    if (!c) return cariYok;
    const cek = cekBul(store as unknown as State, ilkCari);
    if (!cek) return 'Bağlı çek kaydı bulunamadı.';
    const d = {
      tarih: ilkCari.tarih,
      belgeNo: ilkCari.belgeNo,
      aciklama: ilkCari.aciklama,
      cekNo: cek.cekNo,
      banka: cek.banka,
      sube: cek.sube,
      hesapNo: cek.hesapNo,
      kesideci: cek.kesideci,
      vadeTarihi: cek.vadeTarihi,
      tutar: cek.tutar,
    };
    if (ilkCari.islemTuru === 'cek-giris') return <CekGirisModal cari={c} duzenle={d} {...ortak} />;
    return <CekCikisModal cari={c} duzenle={{ ...d, ciroCekId: cek.kendiCekimiz ? undefined : cek.id }} {...ortak} />;
  }
  if (ilkKasa && (ilkKasa.islemTuru === 'cek-tahsilat' || ilkKasa.islemTuru === 'cek-odeme')) {
    return (
      <KasaIslemModal
        tur={ilkKasa.islemTuru}
        kasaId={ilkKasa.kasaId}
        cekId={ilkKasa.cekId}
        duzenle={{ tarih: ilkKasa.tarih, belgeNo: ilkKasa.belgeNo, tutar: ilkKasa.giris + ilkKasa.cikis, aciklama: ilkKasa.aciklama }}
        {...ortak}
      />
    );
  }

  // 4) Banka işlemleri
  if (banka.length) {
    const ana = banka.find((h) => h.islemTuru !== 'masraf');
    const masrafSatiri = banka.find((h) => h.islemTuru === 'masraf' && h.masrafTuru !== 'bsmv') ?? banka.find((h) => h.islemTuru === 'masraf');
    const bsmv = banka.some((h) => h.islemTuru === 'masraf' && h.masrafTuru === 'bsmv' && h !== masrafSatiri);
    const temel = { tarih: banka[0]!.tarih, belgeNo: banka[0]!.belgeNo, bsmv };
    if (!ana) {
      // Yalnızca masraf/komisyon
      if (!masrafSatiri) return 'Kayıt çözümlenemedi.';
      return (
        <BankaIslemModal
          tur="masraf"
          bankaHesapId={masrafSatiri.bankaHesapId}
          duzenle={{
            ...temel,
            tutar: masrafSatiri.cikis,
            aciklama: elleGirilen(masrafSatiri.aciklama, masrafSatiri.masrafTuru && BANKA_MASRAF_ETIKET[masrafSatiri.masrafTuru]),
            masrafTuru: masrafSatiri.masrafTuru,
          }}
          {...ortak}
        />
      );
    }
    const tutar = ana.giris + ana.cikis;
    const masraf = masrafSatiri?.cikis;
    switch (ana.islemTuru) {
      case 'para-yatirma':
      case 'para-cekme': {
        // Kasa ve banka satırının açıklamaları farklıysa ikisi de otomatik oluşmuştur.
        const ortakAciklama = ilkKasa && ilkKasa.aciklama !== ana.aciklama ? '' : ana.aciklama;
        if (ekran === 'kasa' && ilkKasa) {
          return (
            <KasaIslemModal
              tur={ana.islemTuru === 'para-yatirma' ? 'bankaya-yatirilan' : 'bankadan-cekilen'}
              kasaId={ilkKasa.kasaId}
              duzenle={{ tarih: ilkKasa.tarih, belgeNo: ilkKasa.belgeNo, bankaHesapId: ana.bankaHesapId, tutar, aciklama: ortakAciklama }}
              {...ortak}
            />
          );
        }
        return <BankaIslemModal tur={ana.islemTuru} bankaHesapId={ana.bankaHesapId} duzenle={{ ...temel, tutar, aciklama: ortakAciklama, kasaId: ana.kasaId ?? ilkKasa?.kasaId }} {...ortak} />;
      }
      case 'virman-giden':
      case 'virman-gelen': {
        const giden = banka.find((h) => h.islemTuru === 'virman-giden') ?? ana;
        const gelen = banka.find((h) => h.islemTuru === 'virman-gelen');
        const hedefHesap = store.bankaById(gelen?.bankaHesapId ?? giden.karsiBankaHesapId);
        const virmanAciklama = gelen && gelen.aciklama !== giden.aciklama ? '' : elleGirilen(giden.aciklama, hedefHesap && `${hedefHesap.ad} hesabına virman`);
        return (
          <BankaIslemModal
            tur="virman"
            bankaHesapId={giden.bankaHesapId}
            duzenle={{ ...temel, tutar, aciklama: virmanAciklama, hedefBankaHesapId: gelen?.bankaHesapId ?? giden.karsiBankaHesapId, masraf }}
            {...ortak}
          />
        );
      }
      case 'gelen-havale':
      case 'giden-havale': {
        const c = cariOf(ana.cariId ?? ilkCari?.cariId);
        if (!c) return cariYok;
        const bankaAdi = store.bankaById(ana.bankaHesapId)?.banka;
        const havaleAciklama = elleGirilen(ana.aciklama, bankaAdi && `${ana.islemTuru === 'gelen-havale' ? 'Gelen havale/EFT' : 'Giden havale/EFT'} · ${bankaAdi}`);
        if (ekran === 'cari' && !masrafSatiri) {
          return (
            <TahsilatOdemeModal
              tur={ana.islemTuru === 'gelen-havale' ? 'tahsilat' : 'odeme'}
              cari={c}
              duzenle={{ tarih: ana.tarih, belgeNo: ana.belgeNo, odemeSekli: 'banka', hesapId: ana.bankaHesapId, tutar, aciklama: ilkCari && ilkCari.aciklama !== ana.aciklama ? ilkCari.aciklama : havaleAciklama }}
              {...ortak}
            />
          );
        }
        return (
          <BankaIslemModal
            tur={ana.islemTuru}
            bankaHesapId={ana.bankaHesapId}
            cariId={ekran === 'cari' ? c.id : undefined}
            duzenle={{ ...temel, tutar, aciklama: havaleAciklama, cariId: c.id, masraf }}
            {...ortak}
          />
        );
      }
      default:
        return 'Bu banka kaydı düzenlenemez.';
    }
  }

  // 5) Kasadan cari tahsilat / ödeme (nakit)
  if (ilkKasa && (ilkKasa.islemTuru === 'cari-tahsilat' || ilkKasa.islemTuru === 'cari-odeme')) {
    const c = cariOf(ilkKasa.cariId ?? ilkCari?.cariId);
    if (!c) return cariYok;
    const tutar = ilkKasa.giris + ilkKasa.cikis;
    if (ekran === 'kasa') {
      return (
        <KasaIslemModal
          tur={ilkKasa.islemTuru}
          kasaId={ilkKasa.kasaId}
          duzenle={{ tarih: ilkKasa.tarih, belgeNo: ilkKasa.belgeNo, cariId: c.id, tutar, aciklama: ilkKasa.aciklama }}
          {...ortak}
        />
      );
    }
    return (
      <TahsilatOdemeModal
        tur={ilkKasa.islemTuru === 'cari-tahsilat' ? 'tahsilat' : 'odeme'}
        cari={c}
        duzenle={{ tarih: ilkKasa.tarih, belgeNo: ilkKasa.belgeNo, odemeSekli: 'nakit', hesapId: ilkKasa.kasaId, tutar, aciklama: ilkCari?.aciklama ?? ilkKasa.aciklama }}
        {...ortak}
      />
    );
  }
  if (kasa.length) return 'Bu kasa kaydı düzenlenemez.';

  // 6) Yalnızca cari: kredi kartı tahsilat/ödeme, dekontlar
  if (ilkCari && (ilkCari.islemTuru === 'tahsilat' || ilkCari.islemTuru === 'odeme')) {
    const c = cariOf(ilkCari.cariId);
    if (!c) return cariYok;
    // POS hesabı kayıtta tutulur; eski kayıtlarda yoksa açıklamadan bulunur.
    const pos =
      store.posHesaplari.find((p) => p.id === ilkCari.posHesapId) ?? store.posHesaplari.find((p) => ilkCari.aciklama.includes(p.ad)) ?? store.posHesaplari[0];
    return (
      <TahsilatOdemeModal
        tur={ilkCari.islemTuru}
        cari={c}
        duzenle={{ tarih: ilkCari.tarih, belgeNo: ilkCari.belgeNo, odemeSekli: 'kredi-karti', hesapId: pos?.id ?? '', tutar: tutarOf(ilkCari), aciklama: ilkCari.aciklama }}
        {...ortak}
      />
    );
  }
  if (ilkCari && (ilkCari.islemTuru === 'borc-dekontu' || ilkCari.islemTuru === 'alacak-dekontu')) {
    const tur = ilkCari.islemTuru;
    const anaAyak = cari.find((h) => (CARI_ISLEM_YON[tur] === 'borc' ? h.borc > 0 : h.alacak > 0)) ?? ilkCari;
    const karsiAyak = cari.find((h) => h !== anaAyak);
    const c = cariOf(anaAyak.cariId);
    if (!c || !karsiAyak) return cariYok;
    return (
      <DekontModal
        tur={tur}
        cari={c}
        duzenle={{ tarih: anaAyak.tarih, belgeNo: anaAyak.belgeNo, tutar: tutarOf(anaAyak), aciklama: anaAyak.aciklama, karsiAciklama: karsiAyak.aciklama, karsiCariId: karsiAyak.cariId }}
        {...ortak}
      />
    );
  }
  return 'Bu kayıt türü düzenlenemez; silip yeniden girebilirsiniz.';
}

/* ------------------------------------------------------------------ */
/* Açılış fişleri (form depo kapsamı içinde çalışır)                   */
/* ------------------------------------------------------------------ */

function CariAcilisDuzenle({ cari, h, onClose, onSaved }: { cari: CariKart; h: CariHareket; onClose: () => void; onSaved: (m: string) => void }) {
  const store = useCariStore();
  return (
    <AcilisFisiModal
      hesap={`${cariAdi(cari)} · ${cari.kod}`}
      mevcutBakiye={store.hareketlerOf(cari.id).reduce((t, x) => t + x.borc - x.alacak, 0)}
      bakiyeGoster={(k) => <Bakiye kurus={k} />}
      yonlu
      belgeNoUret={(t) => store.sonrakiAcilisBelgeNo('cari', t)}
      duzenle={{ tarih: h.tarih, belgeNo: h.belgeNo, tutar: tutarOf(h), aciklama: h.aciklama, yon: h.borc > 0 ? 'borc' : 'alacak' }}
      kaydet={(d) => {
        store.cariAcilisFisiKaydet({ cariId: cari.id, tarih: d.tarih, belgeNo: d.belgeNo, tutar: d.tutar, aciklama: d.aciklama, yon: d.yon });
        onSaved(`Açılış fişi güncellendi · ${formatMoney(d.tutar)}`);
      }}
      onClose={onClose}
    />
  );
}

function KasaAcilisDuzenle({ h, onClose, onSaved }: { h: KasaHareket; onClose: () => void; onSaved: (m: string) => void }) {
  const store = useCariStore();
  const kasa = store.kasaById(h.kasaId);
  return (
    <AcilisFisiModal
      hesap={kasa ? `${kasa.ad} · ${kasa.kod}` : 'Kasa'}
      mevcutBakiye={store.kasaBakiyesi(h.kasaId)}
      belgeNoUret={(t) => store.sonrakiAcilisBelgeNo('kasa', t)}
      duzenle={{ tarih: h.tarih, belgeNo: h.belgeNo, tutar: h.giris, aciklama: h.aciklama, yon: 'borc' }}
      kaydet={(d) => {
        store.kasaAcilisFisiKaydet({ kasaId: h.kasaId, tarih: d.tarih, belgeNo: d.belgeNo, tutar: d.tutar, aciklama: d.aciklama });
        onSaved(`Açılış fişi güncellendi · ${formatMoney(d.tutar)}`);
      }}
      onClose={onClose}
    />
  );
}

function BankaAcilisDuzenle({ h, onClose, onSaved }: { h: BankaHareket; onClose: () => void; onSaved: (m: string) => void }) {
  const store = useCariStore();
  const hesap = store.bankaById(h.bankaHesapId);
  return (
    <AcilisFisiModal
      hesap={hesap ? `${hesap.ad} · ${hesap.kod}` : 'Banka hesabı'}
      mevcutBakiye={store.bankaBakiyesi(h.bankaHesapId)}
      belgeNoUret={(t) => store.sonrakiAcilisBelgeNo('banka', t)}
      duzenle={{ tarih: h.tarih, belgeNo: h.belgeNo, tutar: h.giris, aciklama: h.aciklama, yon: 'borc' }}
      kaydet={(d) => {
        store.bankaAcilisFisiKaydet({ bankaHesapId: h.bankaHesapId, tarih: d.tarih, belgeNo: d.belgeNo, tutar: d.tutar, aciklama: d.aciklama });
        onSaved(`Açılış fişi güncellendi · ${formatMoney(d.tutar)}`);
      }}
      onClose={onClose}
    />
  );
}
