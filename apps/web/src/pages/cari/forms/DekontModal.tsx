import { useState } from 'react';
import { TarihInput } from '@/components/TarihInput';
import { CARI_ISLEM_ETIKET, formatMoney } from '@muhasebe/shared';
import { Modal } from '@/components/Modal';
import { useKirli } from '@/components/useKirli';
import { MoneyInput } from '@/components/MoneyInput';
import { Button, Field, inputClass } from '@/components/form';
import { useCariStore } from '@/data/cariStore';
import { useBelgeAlani } from '@/components/belge/belgeAlani';
import { CariAvatar, IslemSimge, cariAdi } from '../cariUi';
import { CariSecici } from './CariSecici';
import { type IslemFormProps } from './ortak';
import { islemTarihi, yilAraligi } from '@/data/calismaYili';

/**
 * Borç / alacak dekontu.
 * Kural: borç dekontunda bu kart BORÇ, seçilen karşı kart ALACAK yazılır;
 * alacak dekontunda tersi. Karşı kart seçilmeden ekran kapatılıp kaydedilemez.
 */
export function DekontModal({
  tur,
  cari,
  duzenle,
  onClose,
  onSaved,
}: IslemFormProps & { tur: 'borc-dekontu' | 'alacak-dekontu'; duzenle?: { tarih: string; belgeNo: string; tutar: number; aciklama: string; karsiAciklama?: string; karsiCariId: string } }) {
  const store = useCariStore();
  const [adim, setAdim] = useState<1 | 2>(1);
  const [tarih, setTarih] = useState(duzenle?.tarih ?? islemTarihi());
  const [belgeNo, setBelgeNo] = useState(() => duzenle?.belgeNo ?? store.sonrakiBelgeNo(tur));
  const [tutar, setTutar] = useState<number | null>(duzenle?.tutar ?? null);
  const [aciklama, setAciklama] = useState(duzenle?.aciklama ?? '');
  // Karşı kartın satırına ayrı açıklama yazılabilir; elle değiştirilmedikçe bu kartın açıklamasıyla doldurulur.
  const [karsiAciklama, setKarsiAciklama] = useState(duzenle?.karsiAciklama ?? duzenle?.aciklama ?? '');
  const [karsiAciklamaElle, setKarsiAciklamaElle] = useState(!!duzenle && (duzenle.karsiAciklama ?? duzenle.aciklama) !== duzenle.aciklama);
  const [karsiId, setKarsiId] = useState<string | null>(duzenle?.karsiCariId ?? null);
  const [denendi, setDenendi] = useState(false);
  const [cikisUyarisi, setCikisUyarisi] = useState(false);
  const [kayitHatasi, setKayitHatasi] = useState('');
  const belge = useBelgeAlani([{ tur: 'dekont', etiket: 'Dekont görüntüsü / dosyası' }]);

  const borcDekontu = tur === 'borc-dekontu';
  const karsiTaraf = borcDekontu ? 'alacak' : 'borç';
  const karsi = store.cariById(karsiId ?? undefined);
  const hata1 = !tutar || tutar <= 0 ? 'Tutar sıfırdan büyük olmalı.' : !belgeNo.trim() ? 'Belge no zorunlu.' : '';

  function devam() {
    setDenendi(true);
    if (hata1) return;
    if (!karsiAciklamaElle) setKarsiAciklama(aciklama);
    setAdim(2);
  }

  async function kaydet() {
    if (!karsiId || !tutar) return;
    setKayitHatasi('');
    try {
      await belge.kaydet(() => store.dekontKaydet({ tur, cariId: cari.id, karsiCariId: karsiId, tarih, belgeNo: belgeNo.trim(), tutar, aciklama: aciklama.trim(), karsiAciklama: karsiAciklama.trim() }));
    } catch (e) {
      setKayitHatasi(e instanceof Error ? e.message : 'Dekont kaydedilemedi.');
      return;
    }
    onSaved(`${CARI_ISLEM_ETIKET[tur]} ${duzenle ? 'güncellendi' : 'kaydedildi'} · karşı kart: ${karsi ? cariAdi(karsi) : ''}`);
  }

  /** Karşı kart seçilmeden çıkılmak istenirse uyar. */
  function kapatIstegi() {
    if (adim === 2 && !karsiId && !cikisUyarisi) setCikisUyarisi(true);
    else onClose();
  }

  const satirlar = [
    { kart: cari, borc: borcDekontu ? tutar : null, alacak: borcDekontu ? null : tutar, rol: 'Bu kart', aciklama: aciklama.trim() },
    { kart: karsi, borc: borcDekontu ? null : tutar, alacak: borcDekontu ? tutar : null, rol: 'Karşı kart', aciklama: karsiAciklama.trim() || aciklama.trim() },
  ];
  const toplam = (k: 'borc' | 'alacak') => satirlar.reduce((t, s) => t + (s[k] ?? 0), 0);

  const kirli = useKirli([tarih, belgeNo, tutar, aciklama, karsiAciklama, karsiId]);

  return (
    <Modal
      kirli={kirli}
      open
      onClose={kapatIstegi}
      size="lg"
      title={duzenle ? `${CARI_ISLEM_ETIKET[tur]} · düzenle` : CARI_ISLEM_ETIKET[tur]}
      subtitle={`${cariAdi(cari)} · ${cari.kod}`}
      icon={<IslemSimge tur={tur} className="size-10" />}
      footer={
        adim === 1 ? (
          <>
            <Button variant="secondary" onClick={onClose}>
              Vazgeç
            </Button>
            <Button onClick={devam}>Devam · {karsiTaraf} kartını seç</Button>
          </>
        ) : (
          <>
            <Button variant="ghost" onClick={() => setAdim(1)} className="mr-auto">
              Geri
            </Button>
            {kayitHatasi && <p className="w-full text-xs text-rose-600 sm:order-first sm:w-auto">{kayitHatasi}</p>}
            <Button onClick={kaydet} disabled={!karsiId}>
              {duzenle ? 'Değişiklikleri kaydet' : 'Dekontu kaydet'}
            </Button>
          </>
        )
      }
    >
      {/* Adım göstergesi */}
      <ol className="mb-5 flex items-center gap-2 text-xs font-medium">
        {[
          { n: 1, l: 'Dekont bilgileri' },
          { n: 2, l: `Karşı ${karsiTaraf} kartı` },
        ].map((s, i) => (
          <li key={s.n} className="flex items-center gap-2">
            {i > 0 && <span className="h-px w-6 bg-slate-200" />}
            <span className={`grid size-6 place-items-center rounded-full ${adim >= s.n ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-500'}`}>{s.n}</span>
            <span className={adim === s.n ? 'text-slate-900' : 'text-slate-500'}>{s.l}</span>
          </li>
        ))}
      </ol>

      {adim === 1 ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Tarih" required>
              {(id) => <TarihInput id={id} className={inputClass} {...yilAraligi()} value={tarih} onChange={(e) => setTarih(e.target.value)} />}
            </Field>
            <Field label="Dekont no" required>
              {(id) => <input id={id} autoCapitalize="characters" autoCorrect="off" spellCheck={false} enterKeyHint="next" className={`${inputClass} font-mono`} value={belgeNo} onChange={(e) => setBelgeNo(e.target.value)} />}
            </Field>
          </div>
          <Field label="Tutar" required error={denendi && hata1}>
            {(id) => <MoneyInput id={id} value={tutar} onChange={setTutar} className="text-base font-semibold" />}
          </Field>
          <Field label="Açıklama (bu kart)" hint="Karşı kartın açıklamasını bir sonraki adımda ayrıca değiştirebilirsiniz.">
            {(id) => <input id={id} className={inputClass} value={aciklama} onChange={(e) => setAciklama(e.target.value)} placeholder="Örn. Masraf yansıtma" />}
          </Field>
          <p className="rounded-xl bg-brand-50/70 px-3 py-2.5 text-xs text-brand-800">
            Bu kart <b>{borcDekontu ? 'borç' : 'alacak'}</b> tarafına yazılır. Bir sonraki adımda <b>{karsiTaraf}</b> karşılığının yazılacağı kartı
            seçeceksiniz; seçim yapılmadan dekont kaydedilmez.
          </p>
          {belge.alan}
        </div>
      ) : (
        <div className="space-y-4">
          {cikisUyarisi && (
            <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl bg-amber-50 px-3 py-2.5 text-sm text-amber-900 ring-1 ring-amber-200">
              <span className="flex-1">
                {karsiTaraf[0]?.toLocaleUpperCase('tr-TR')}
                {karsiTaraf.slice(1)} karşılığı seçilmedi; çıkarsanız dekont kaydedilmez.
              </span>
              <button type="button" className="font-medium text-amber-900 underline" onClick={onClose}>
                Yine de çık
              </button>
              <button type="button" className="font-medium text-amber-900" onClick={() => setCikisUyarisi(false)}>
                Kartı seç
              </button>
            </div>
          )}
          <div>
            <p className="mb-2 text-sm font-medium text-slate-800">
              {borcDekontu ? 'Alacak karşılığı hangi karta yazılsın?' : 'Borç karşılığı hangi karta yazılsın?'}
            </p>
            <CariSecici
              haricId={cari.id}
              seciliId={karsiId}
              autoFocus
              onSelect={(id) => {
                setKarsiId(id);
                setCikisUyarisi(false);
              }}
            />
          </div>

          <Field label={`Karşı kart açıklaması${karsi ? ` (${cariAdi(karsi)})` : ''}`} hint="Boş bırakılırsa bu kartın açıklaması yazılır.">
            {(id) => (
              <input
                id={id}
                className={inputClass}
                value={karsiAciklama}
                placeholder={aciklama || 'Örn. Masraf yansıtma'}
                onChange={(e) => {
                  setKarsiAciklama(e.target.value);
                  setKarsiAciklamaElle(true);
                }}
              />
            )}
          </Field>

          {/* Fiş önizleme: iki ayak, Σborç = Σalacak */}
          <div className="overflow-hidden rounded-2xl ring-1 ring-slate-200">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs text-slate-500">
                <tr>
                  <th className="px-3 py-2 font-medium">Kart</th>
                  <th className="px-3 py-2 text-right font-medium">Borç</th>
                  <th className="px-3 py-2 text-right font-medium">Alacak</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {satirlar.map((s) => (
                  <tr key={s.rol}>
                    <td className="px-3 py-2">
                      {s.kart ? (
                        <span className="flex items-center gap-2">
                          <CariAvatar cari={s.kart} />
                          <span className="min-w-0">
                            <span className="block truncate font-medium text-slate-900">{cariAdi(s.kart)}</span>
                            <span className="block truncate text-xs text-slate-500">
                              {s.rol}
                              {s.aciklama ? ` · ${s.aciklama}` : ''}
                            </span>
                          </span>
                        </span>
                      ) : (
                        <span className="text-slate-400 italic">{s.rol} seçilmedi</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{s.borc ? formatMoney(s.borc) : ''}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{s.alacak ? formatMoney(s.alacak) : ''}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-slate-50 text-xs font-semibold text-slate-700">
                <tr>
                  <td className="px-3 py-2">Toplam</td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatMoney(toplam('borc'))}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatMoney(toplam('alacak'))}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </Modal>
  );
}
