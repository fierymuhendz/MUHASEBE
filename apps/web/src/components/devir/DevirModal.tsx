import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { formatMiktar, formatMoney } from '@muhasebe/shared';
import { useAuth } from '@/auth/AuthContext';
import { Modal } from '@/components/Modal';
import { Yukleniyor } from '@/components/Yukleniyor';
import { Button } from '@/components/form';
import { TransferIcon } from '@/components/icons';
import { useCalismaYili } from '@/data/cariStore';
import { DEVIR_ETIKET, DEVIR_KALEMLERI, devirFarklari, devirHesapla, type DevirKalemi, type DevirSecimi } from '@/data/donemler';

/** Ana ekrandaki "Devir" düğmesi: seçili yıldan sonraki yıla devir ekranını açar. */
export function DevirDugmesi() {
  const { yil, yillar, yilVerisi, yillariYukle } = useCalismaYili();
  const [acik, setAcik] = useState(false);
  // Bulutta yalnızca seçili yıl yüklüdür. Devrin güncelliğine bakmak için komşu yıl yalnızca aralarında devir
  // varsa arkada yüklenir: sonraki yıl varsa (bu yıldan devir almış olabilir) ve bu yıl önceki yıldan devir aldıysa.
  const buYilDevirKaynagi = yil ? yilVerisi(yil)?.devirler.some((d) => d.kaynakYil === yil - 1) : false;
  const gereken = yil ? [yil + 1, ...(buYilDevirKaynagi ? [yil - 1] : [])].filter((y) => yillar.includes(y)).join(',') : '';
  useEffect(() => {
    // Uyarı içindir; olmazsa Devir penceresi yine yükler.
    if (gereken) void yillariYukle(gereken.split(',').map(Number)).catch(() => undefined);
  }, [gereken, yillariYukle]);
  // Devir yapıldıktan sonra kaynak yıl değiştiyse yeni yılın açılışı bayat kalır: kullanıcı uyarılır.
  const bayat = useMemo(() => {
    if (!yil) return [];
    const sonuc: string[] = [];
    const kontrol = (k: number) => {
      const kaynak = yilVerisi(k);
      const hedef = yilVerisi(k + 1);
      if (kaynak && hedef) for (const f of devirFarklari(kaynak, k, hedef)) sonuc.push(`${k} → ${k + 1} devri güncel değil (${f}).`);
    };
    kontrol(yil);
    kontrol(yil - 1);
    return sonuc;
  }, [yil, yilVerisi]);
  if (!yil) return null;
  return (
    <>
      {bayat.length > 0 && (
        <p role="status" className="basis-full rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          {bayat.join(' ')} Devri tekrar yaparak yeni yılın açılış fişlerini güncelleyin.
        </p>
      )}
      <button
        type="button"
        onClick={() => setAcik(true)}
        className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-xs transition hover:border-brand-300 hover:text-brand-700"
      >
        <TransferIcon className="size-4" />
        Devir <span className="text-slate-400">{yil} → {yil + 1}</span>
      </button>
      {acik && <DevirModal onClose={() => setAcik(false)} />}
    </>
  );
}

const tarihSaat = (iso: string) => new Date(iso).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/**
 * Devir ekranı: N yılındaki hangi bakiyelerin N+1 yılına açılış fişi olarak aktarılacağını sorar.
 * Onaydan sonra seçilenler 01.01.N+1 tarihli açılış fişleri olarak yazılır. Devir tekrar yapılabilir:
 * önceki devir fişleri güncel bakiyelerle yenilenir, yeni yılda girilen diğer kayıtlar değişmez.
 */
export function DevirModal({ onClose }: { onClose: () => void }) {
  const { yil, yilYuklu, yillariYukle } = useCalismaYili();
  const hedefYil = yil! + 1;
  // Tekrar devirde hedef yılın mevcut hali gerekir (bulutta yalnızca seçili yıl yüklüdür; hedef burada yüklenir).
  const [hata, setHata] = useState('');
  useEffect(() => {
    yillariYukle([hedefYil]).catch((e: unknown) => setHata(e instanceof Error ? e.message : String(e)));
  }, [hedefYil, yillariYukle]);
  if (yilYuklu(hedefYil)) return <DevirIcerik onClose={onClose} />;
  return (
    <Modal open onClose={onClose} title={`Devir: ${yil} → ${hedefYil}`} icon={<TransferIcon className="size-5" />} size="lg">
      {hata ? (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {hedefYil} yılının verileri yüklenemedi: {hata}
        </p>
      ) : (
        <Yukleniyor metin={`${hedefYil} yılının verileri yükleniyor…`} className="p-0" />
      )}
    </Modal>
  );
}

function DevirIcerik({ onClose }: { onClose: () => void }) {
  const { yil, yilVerisi, devirYap, yilSec } = useCalismaYili();
  const { kullanici } = useAuth();
  const navigate = useNavigate();
  const kaynakYil = yil!;
  const hedefYil = kaynakYil + 1;
  const kaynak = yilVerisi(kaynakYil);
  const hedef = yilVerisi(hedefYil);
  const onceki = hedef?.devirler.find((d) => d.kaynakYil === kaynakYil);
  const h = useMemo(() => (kaynak ? devirHesapla(kaynak, kaynakYil) : null), [kaynak, kaynakYil]);
  const [secim, setSecim] = useState<DevirSecimi>(() => onceki?.secim ?? { kasa: true, banka: true, cari: true, stok: true, cek: true, fatura: true });
  const [adim, setAdim] = useState<'sec' | 'onay' | 'tamam'>('sec');
  const [hata, setHata] = useState('');

  if (!h) return null;

  const ozet: Record<DevirKalemi, { adet: number; detay: string }> = {
    kasa: { adet: h.kasa.length, detay: formatMoney(h.kasa.reduce((t, x) => t + x.bakiye, 0)) },
    banka: { adet: h.banka.length, detay: formatMoney(h.banka.reduce((t, x) => t + x.bakiye, 0)) },
    cari: {
      adet: h.cari.length,
      detay: `${h.cari.filter((x) => x.bakiye > 0).length} borçlu ${formatMoney(h.cari.filter((x) => x.bakiye > 0).reduce((t, x) => t + x.bakiye, 0))} · ${h.cari.filter((x) => x.bakiye < 0).length} alacaklı ${formatMoney(h.cari.filter((x) => x.bakiye < 0).reduce((t, x) => t - x.bakiye, 0))}`,
    },
    stok: { adet: h.stok.length, detay: `Değer ${formatMoney(Math.round(h.stok.reduce((t, x) => t + x.ozet.deger, 0)))}` },
    cek: {
      adet: h.cek.length,
      detay: `${h.cek.filter((c) => c.durum === 'portfoy').length} portföyde · ${h.cek.filter((c) => c.durum === 'verildi').length} verilen · ${formatMoney(h.cek.reduce((t, c) => t + c.tutar, 0))}`,
    },
    fatura: {
      adet: h.fatura.length,
      detay: `Tahsil edilecek ${formatMoney(h.fatura.filter((t) => t.yon === 'tahsil').reduce((s, t) => s + t.kalan, 0))} · Ödenecek ${formatMoney(h.fatura.filter((t) => t.yon === 'odeme').reduce((s, t) => s + t.kalan, 0))}`,
    },
  };
  const seciliSayisi = DEVIR_KALEMLERI.filter((k) => secim[k]).length;

  function onayla() {
    setHata('');
    try {
      devirYap(secim, kullanici?.adSoyad || kullanici?.eposta || 'Bilinmeyen kullanıcı');
      setAdim('tamam');
    } catch (e) {
      setHata(e instanceof Error ? e.message : 'Devir yapılamadı.');
      setAdim('sec');
    }
  }

  function yeniYilaGec() {
    void yilSec(hedefYil);
    onClose();
    navigate('/', { replace: true });
  }

  const footer =
    adim === 'tamam' ? (
      <>
        <Button variant="secondary" onClick={onClose}>
          {kaynakYil} yılında kal
        </Button>
        <Button onClick={yeniYilaGec}>{hedefYil} yılına geç</Button>
      </>
    ) : adim === 'onay' ? (
      <>
        <Button variant="secondary" onClick={() => setAdim('sec')}>
          Geri
        </Button>
        <Button onClick={onayla}>Evet, devret</Button>
      </>
    ) : (
      <>
        <Button variant="secondary" onClick={onClose}>
          Vazgeç
        </Button>
        <Button onClick={() => setAdim('onay')} disabled={!seciliSayisi}>
          Devret
        </Button>
      </>
    );

  return (
    <Modal
      open
      onClose={onClose}
      title={`Devir: ${kaynakYil} → ${hedefYil}`}
      subtitle={`${kaynakYil} yılı sonundaki bakiyeler ${hedefYil} yılına 01.01.${hedefYil} tarihli açılış fişi olarak aktarılır.`}
      icon={<TransferIcon className="size-5" />}
      footer={footer}
      size="lg"
    >
      {adim === 'tamam' ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          <p className="font-semibold">Devir tamamlandı.</p>
          <p className="mt-1">
            Seçilen kalemler {hedefYil} yılında 01.01.{hedefYil} tarihli açılış fişi olarak yazıldı (fiş no DVR-{hedefYil}-…). Açılış fişleri ilgili kasa, banka, cari ve stok
            ekranlarında görünür; sağ tıkla düzenlenebilir ya da silinebilir.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {onceki && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
              Bu devir daha önce <b>{tarihSaat(onceki.zaman)}</b> tarihinde {onceki.kullanici} tarafından yapıldı. Tekrar devredilirse {hedefYil} yılındaki önceki devir
              fişleri silinip güncel bakiyelerle yeniden yazılır; {hedefYil} yılında girilen diğer kayıtlar değişmez.
            </div>
          )}
          {!onceki && hedef && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
              {hedefYil} yılı zaten açılmış. Devir fişleri mevcut kayıtlara eklenir; eksik kartlar kopyalanır.
            </div>
          )}
          {adim === 'onay' && (
            <div className="rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-800">
              Aşağıdaki <b>{seciliSayisi}</b> kalem {hedefYil} yılına devredilecek. Onaylıyor musunuz?
            </div>
          )}
          <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200">
            {DEVIR_KALEMLERI.filter((k) => adim === 'sec' || secim[k]).map((k) => (
              <li key={k}>
                <label className={`flex items-start gap-3 px-4 py-3 ${adim === 'sec' ? 'cursor-pointer hover:bg-slate-50' : ''}`}>
                  <input
                    type="checkbox"
                    className="mt-0.5 size-4 rounded border-slate-300 accent-brand-600"
                    checked={secim[k]}
                    disabled={adim !== 'sec'}
                    onChange={(e) => setSecim((s) => ({ ...s, [k]: e.target.checked }))}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <span className="text-sm font-medium text-slate-800">{DEVIR_ETIKET[k].baslik}</span>
                      <span className="text-xs font-medium text-slate-500 tabular-nums">{ozet[k].adet ? `${ozet[k].adet} kayıt` : 'Devredilecek kayıt yok'}</span>
                    </span>
                    <span className="block text-xs text-slate-500">{DEVIR_ETIKET[k].aciklama}</span>
                    {ozet[k].adet > 0 && <span className="mt-0.5 block text-xs text-slate-700 tabular-nums">{ozet[k].detay}</span>}
                    {adim === 'onay' && k === 'stok' && h.stok.length > 0 && (
                      <span className="mt-1 block text-xs text-slate-400">
                        {h.stok.slice(0, 4).map((x) => `${x.kart.ad} ${formatMiktar(x.ozet.kalan)} ${x.kart.birim}`).join(' · ')}
                        {h.stok.length > 4 ? ' …' : ''}
                      </span>
                    )}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <p className="text-xs text-slate-400">
            Cari, kasa, banka ve stok kartları seçimden bağımsız olarak {hedefYil} yılına kopyalanır (yalnızca orada olmayanlar).
          </p>
          {hata && <p className="text-sm text-rose-600">{hata}</p>}
        </div>
      )}
    </Modal>
  );
}
