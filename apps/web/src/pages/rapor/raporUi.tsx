/* Rapor görünümü ortak parçaları: KPI kutuları ve bölüm tablosu. */
import { Fragment, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { formatKurusInput, formatMoney, parseKurus } from '@muhasebe/shared';
import { hucreMetni } from './raporBicim';
import type { Bolum, Kpi, KpiTon, Satir } from './raporModel';

const TON: Record<KpiTon, string> = {
  pozitif: 'text-emerald-700',
  negatif: 'text-rose-700',
  uyari: 'text-amber-700',
  notr: 'text-slate-900',
};

export function KpiIzgara({ kpiler }: { kpiler: Kpi[] }) {
  return (
    <section aria-label="Özet göstergeler" className={`mb-5 grid grid-cols-2 gap-3 ${kpiler.length >= 4 && kpiler.length % 3 !== 0 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'} print:grid-cols-4`}>
      {kpiler.map((k) => {
        const ton = k.ton ?? 'notr';
        return (
          <div key={k.etiket} className="rounded-xl border border-slate-200 bg-white px-4 py-3 print:break-inside-avoid print:shadow-none">
            <p className="text-xs leading-tight font-medium text-slate-500">{k.etiket}</p>
            <p className={`mt-0.5 text-base font-semibold [overflow-wrap:anywhere] tabular-nums sm:text-lg ${TON[ton]}`}>{typeof k.deger === 'number' ? formatMoney(k.deger) : k.deger}</p>
            {k.ipucu && <p className="text-xs text-slate-400">{k.ipucu}</p>}
          </div>
        );
      })}
    </section>
  );
}

const SAYISAL = new Set(['para', 'bakiye', 'miktar', 'sayi', 'yuzde']);

const SATIR_STIL: Record<NonNullable<Satir['stil']>, string> = {
  ara: 'bg-slate-50 font-medium text-slate-800',
  baslik: 'bg-slate-50/70 text-xs font-semibold tracking-wide text-slate-500 uppercase',
  vurgu: 'bg-brand-50/70 font-semibold text-slate-900',
  uyari: 'bg-amber-50/70',
  soluk: 'text-slate-400',
};

/** Raporda elle girilen tutar kaydı (ör. stok birim fiyatı); null alanı boşaltır. */
export type GirisKaydet = (anahtar: string, kurus: number | null) => void;

/**
 * Tablo içinde tutar girişi: yazarken kaydetmez, alandan çıkınca ya da Enter'da kaydeder (Esc vazgeçer).
 * Boş bırakılırsa elle değer kaldırılır.
 */
function TutarHucresi({ deger, etiket, kaydet }: { deger: number | null; etiket: string; kaydet: (k: number | null) => void }) {
  const metin = (d: number | null) => (d == null ? '' : formatKurusInput(d));
  const [text, setText] = useState(metin(deger));
  const [odak, setOdak] = useState(false);
  useEffect(() => {
    if (!odak) setText(metin(deger));
  }, [deger, odak]);
  const bitir = () => {
    const k = text.trim() ? parseKurus(text) : null;
    if (text.trim() && k == null) {
      setText(metin(deger));
      return;
    }
    if (k !== deger) kaydet(k);
    setText(metin(k));
  };
  return (
    <>
      <input
        inputMode="decimal"
        autoComplete="off"
        aria-label={etiket}
        placeholder="—"
        value={text}
        onFocus={() => setOdak(true)}
        onBlur={() => {
          setOdak(false);
          bitir();
        }}
        onChange={(e) => setText(e.target.value.replace(/[^\d.,\s]/g, ''))}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') {
            setText(metin(deger));
            setOdak(false);
            e.currentTarget.blur();
          }
        }}
        className={`w-28 rounded-lg border px-2 py-1 text-right text-sm tabular-nums outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 print:hidden ${deger != null ? 'border-brand-300 bg-brand-50/60 font-medium text-slate-900' : 'border-slate-200 bg-white text-slate-700'}`}
      />
      <span className="hidden print:inline">{deger != null ? formatMoney(deger) : ''}</span>
    </>
  );
}

export function BolumTablosu({ bolum, id, girisKaydet }: { bolum: Bolum; id?: string; girisKaydet?: GirisKaydet }) {
  const navigate = useNavigate();
  const { kolonlar } = bolum;
  const hucreSinif = (i: number) => {
    const k = kolonlar[i];
    return `${k && SAYISAL.has(k.tip ?? '') ? 'text-right tabular-nums whitespace-nowrap' : 'text-left'} ${k?.ikincil ? 'hidden md:table-cell print:table-cell' : ''} ${k?.tip === 'tarih' ? 'whitespace-nowrap' : ''} ${i === 0 && kolonlar.length > 6 && !k?.tip ? 'min-w-44' : !k?.tip && !k?.ikincil && k?.baslik ? 'min-w-32' : ''}`;
  };
  const negatifMi = (d: unknown, i: number) => typeof d === 'number' && d < 0 && kolonlar[i]?.tip === 'para';
  /** Gövde satırlarında sıfır tutarlar soluk gösterilir; dolu hücreler öne çıkar. */
  const sifirMi = (d: unknown, i: number) => d === 0 && (kolonlar[i]?.tip === 'para' || kolonlar[i]?.tip === 'miktar');
  return (
    <section id={id} className="mb-5 scroll-mt-4 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm print:mb-4 print:rounded-none print:border-0 print:shadow-none">
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-slate-100 px-4 py-3 print:px-0 print:py-1.5">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-slate-900">{bolum.baslik}</h2>
          {bolum.aciklama && <p className="mt-0.5 text-xs text-slate-500">{bolum.aciklama}</p>}
        </div>
        <span className="text-xs text-slate-400 print:hidden">{bolum.satirlar.filter((s) => !s.stil || s.stil === 'uyari' || s.stil === 'soluk').length} satır</span>
      </header>
      <div className={`tablo-kaydir ${bolum.kaydir ? 'max-h-[26rem] overflow-auto overscroll-contain sm:max-h-[32rem]' : 'overflow-x-auto'} print:max-h-none print:overflow-visible`}>
        <table className="w-full text-sm print:text-xs">
          <thead className={bolum.kaydir ? 'sticky top-0 z-10 print:static' : undefined}>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500 print:bg-transparent">
              {kolonlar.map((k, i) => (
                <th key={i} scope="col" className={`px-3 py-2 font-medium first:pl-4 last:pr-4 print:px-1.5 ${hucreSinif(i)}`}>
                  {k.baslik}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {bolum.satirlar.length === 0 && (
              <tr>
                <td colSpan={kolonlar.length} className="px-4 py-8 text-center text-sm text-slate-400">
                  {bolum.bos ?? 'Kayıt yok.'}
                </td>
              </tr>
            )}
            {bolum.satirlar.map((s, r) => (
              <tr
                key={r}
                onClick={s.link ? () => navigate(s.link!) : undefined}
                className={`border-b border-slate-100 last:border-0 print:break-inside-avoid ${s.stil ? SATIR_STIL[s.stil] : 'text-slate-700'} ${s.link ? 'cursor-pointer hover:bg-brand-50/40' : ''}`}
              >
                {s.hucreler.map((d, i) =>
                  i === bolum.duzenlenebilirKolon && s.anahtar && girisKaydet ? (
                    <td key={i} onClick={(e) => e.stopPropagation()} className={`cursor-default px-3 py-1 first:pl-4 last:pr-4 print:px-1.5 print:py-1 ${hucreSinif(i)}`}>
                      <TutarHucresi
                        deger={typeof d === 'number' ? d : null}
                        etiket={`${kolonlar[i]?.baslik ?? 'Tutar'}: ${s.hucreler[2] ?? s.hucreler[1] ?? ''}`}
                        kaydet={(k) => girisKaydet(s.anahtar!, k)}
                      />
                    </td>
                  ) : (
                    <td key={i} className={`px-3 py-2 first:pl-4 last:pr-4 print:px-1.5 print:py-1 ${hucreSinif(i)} ${negatifMi(d, i) ? 'text-rose-600' : sifirMi(d, i) ? 'text-slate-300' : ''} ${i === 1 && s.link ? 'font-medium text-slate-900' : ''}`}>
                      {hucreMetni(d, kolonlar[i]?.tip)}
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
          {bolum.toplam && bolum.satirlar.length > 0 && (
            <tfoot className={bolum.kaydir ? 'sticky bottom-0 z-10 print:static' : undefined}>
              <tr className="border-t-2 border-slate-200 bg-slate-50 font-semibold text-slate-900 print:bg-transparent">
                {bolum.toplam.map((d, i) => (
                  <td key={i} className={`px-3 py-2.5 first:pl-4 last:pr-4 print:px-1.5 ${hucreSinif(i)} ${negatifMi(d, i) ? 'text-rose-600' : ''}`}>
                    {hucreMetni(d, kolonlar[i]?.tip)}
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </section>
  );
}

/** Bölümleri kısım başlıklarıyla çizer. */
export function Bolumler({ bolumler, girisKaydet }: { bolumler: Bolum[]; girisKaydet?: GirisKaydet }) {
  let onceki: string | undefined;
  return (
    <>
      {bolumler.map((b, i) => {
        const yeniKisim = b.kisim && b.kisim !== onceki;
        onceki = b.kisim;
        return (
          <Fragment key={i}>
            {yeniKisim && (
              <h2 id={`kisim-${i}`} className="mt-8 mb-3 scroll-mt-4 border-b border-slate-200 pb-2 text-lg font-semibold text-slate-900 first:mt-0 print:mt-4 print:break-after-avoid">
                {b.kisim}
              </h2>
            )}
            <BolumTablosu bolum={b} id={`bolum-${i}`} girisKaydet={girisKaydet} />
          </Fragment>
        );
      })}
    </>
  );
}
