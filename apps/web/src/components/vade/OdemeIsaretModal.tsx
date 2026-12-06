/**
 * "Ödendi işaretle" penceresi (vade takibi). YALNIZCA takip işaretidir: kasa, banka ya da cari hareketi
 * oluşturmaz. Kısmi ödeme girilebilir; kalan tutar listelerde güncellenir, sıfırlanınca fatura listeden düşer.
 * Daha önce düşülen işaretler buradan tek tek geri alınabilir.
 */
import { useState } from 'react';
import { TarihInput } from '@/components/TarihInput';
import { CARI_ISLEM_ETIKET, VADE_DURUM_ETIKET, formatMoney } from '@muhasebe/shared';
import { useAuth } from '@/auth/AuthContext';
import { Modal } from '@/components/Modal';
import { MoneyInput } from '@/components/MoneyInput';
import { Button, Field, bugunISO, formatTarih, inputClass } from '@/components/form';
import { CheckIcon } from '@/components/icons';
import { useCariStore } from '@/data/cariStore';
import { faturaTaraf } from '@/pages/fatura/faturaUi';
import { islemTarihi, yilAraligi } from '@/data/calismaYili';

export function OdemeIsaretModal({ faturaId, onClose, onMesaj }: { faturaId: string; onClose: () => void; onMesaj: (m: string) => void }) {
  const store = useCariStore();
  const { kullanici } = useAuth();
  const bugun = bugunISO();
  const takip = store.faturaTakibi(faturaId, bugun);
  const [tarih, setTarih] = useState(islemTarihi);
  const [tutar, setTutar] = useState<number | null>(takip?.kalan || null);
  const [aciklama, setAciklama] = useState('');
  const [hata, setHata] = useState('');

  if (!takip) {
    return (
      <Modal open onClose={onClose} title="Ödendi işaretle">
        <p className="text-sm text-slate-600">Bu fatura vade takibinde değil (peşin ya da iade faturası).</p>
      </Modal>
    );
  }
  const f = takip.fatura;
  const t = faturaTaraf(f, store.cariById);
  const tahsil = takip.yon === 'tahsil';
  const kapali = takip.kalan <= 0;

  function kaydet() {
    setHata('');
    if (!tutar || tutar <= 0) return setHata('Ödenen tutarı girin.');
    if (!tarih) return setHata('Ödeme tarihini girin.');
    try {
      const r = store.faturaOdemeIsaretle({ faturaId, tarih, tutar, aciklama, kullanici: kullanici?.adSoyad || kullanici?.eposta || 'Bilinmeyen kullanıcı' });
      onMesaj(r.kalan > 0 ? `${f.belgeNo} kısmi ödendi · kalan ${formatMoney(r.kalan)}` : `${f.belgeNo} ödendi işaretlendi, listeden kalktı`);
      onClose();
    } catch (e) {
      setHata(e instanceof Error ? e.message : 'İşaretlenemedi.');
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={tahsil ? 'Tahsil edildi işaretle' : 'Ödendi işaretle'}
      subtitle={`${CARI_ISLEM_ETIKET[f.tur]} ${f.belgeNo} · ${t.ad}`}
      icon={
        <span className="grid size-10 place-items-center rounded-xl bg-emerald-50 text-emerald-600">
          <CheckIcon className="size-5" />
        </span>
      }
      footer={
        <>
          {hata && <p className="mr-auto text-xs text-rose-600">{hata}</p>}
          <Button variant="secondary" onClick={onClose}>
            Kapat
          </Button>
          {!kapali && (
            <Button onClick={kaydet}>
              <CheckIcon className="size-4" />
              İşaretle{tutar ? ` · ${formatMoney(tutar)}` : ''}
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-4">
        <dl className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-50 p-3 text-sm sm:grid-cols-4">
          <Kutu l="Fatura tutarı" v={formatMoney(takip.tutar)} />
          <Kutu l="İşaretlenen" v={formatMoney(takip.odenen)} />
          <Kutu l="İade" v={formatMoney(takip.iade)} />
          <Kutu l="Kalan" v={formatMoney(takip.kalan)} vurgu />
        </dl>
        <p className="text-xs text-slate-500">
          {takip.tip === 'vadeli' ? `Vade ${formatTarih(f.vadeTarihi)}` : 'Vadesiz (açık hesap)'}
          {!kapali && ` · ${VADE_DURUM_ETIKET[takip.durum]} listesinde`}
        </p>

        {kapali ? (
          <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800 ring-1 ring-emerald-200 ring-inset">
            {takip.cariKapali
              ? `Cari hesap bakiyesi sıfır olduğu için bu fatura otomatik olarak ${tahsil ? 'tahsil edildi' : 'ödendi'} sayıldı (${formatMoney(takip.kapanan)}); takip listelerinde görünmüyor. Cariye yeni hareket girilip bakiye sıfırdan çıkarsa listeye döner.`
              : 'Bu fatura tamamen ödendi; takip listelerinde görünmüyor. Bir işareti geri alırsanız listeye döner.'}
          </p>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={tahsil ? 'Tahsil edilen tutar' : 'Ödenen tutar'} required hint={tutar && tutar < takip.kalan ? `Kısmi: ${formatMoney(takip.kalan - tutar)} listede kalır` : 'Tamamı: fatura listeden kalkar'}>
                {(id) => (
                  <div className="flex gap-2">
                    <MoneyInput id={id} value={tutar} onChange={setTutar} />
                    <Button variant="secondary" onClick={() => setTutar(takip.kalan)} className="shrink-0 px-3">
                      Tamamı
                    </Button>
                  </div>
                )}
              </Field>
              <Field label="Ödeme tarihi" required>
                {(id) => <TarihInput id={id} className={inputClass} {...yilAraligi()} value={tarih} onChange={(e) => setTarih(e.target.value)} />}
              </Field>
            </div>
            <Field label="Açıklama">{(id) => <input id={id} className={inputClass} value={aciklama} onChange={(e) => setAciklama(e.target.value)} placeholder="Örn. havale ile ödendi" />}</Field>
            <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800 ring-1 ring-amber-200 ring-inset">
              Bu yalnızca takip işaretidir; kasa, banka ya da cari hareketi oluşturmaz. {tahsil ? 'Tahsilatı' : 'Ödemeyi'} kasa/banka ekranından ayrıca kaydedin.
            </p>
          </>
        )}

        {takip.isaretler.length > 0 && (
          <section>
            <h3 className="mb-2 text-xs font-semibold text-slate-600">İşaretlenen ödemeler</h3>
            <ul className="divide-y divide-slate-100 rounded-2xl ring-1 ring-slate-200">
              {takip.isaretler.map((i) => (
                <li key={i.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-slate-800 tabular-nums">
                      {formatMoney(i.tutar)} <span className="font-normal text-slate-500">· {formatTarih(i.tarih)}</span>
                    </p>
                    <p className="truncate text-xs text-slate-400">
                      {i.aciklama ? `${i.aciklama} · ` : ''}
                      {i.kullanici}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    className="shrink-0 px-2.5 py-1.5 text-xs"
                    onClick={() => {
                      store.odemeIsaretiGeriAl(i.id);
                      onMesaj(`${formatMoney(i.tutar)} işareti geri alındı`);
                    }}
                  >
                    ↺ Geri al
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </Modal>
  );
}

function Kutu({ l, v, vurgu }: { l: string; v: string; vurgu?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{l}</dt>
      <dd className={`font-semibold tabular-nums ${vurgu ? 'text-brand-700' : 'text-slate-800'}`}>{v}</dd>
    </div>
  );
}
