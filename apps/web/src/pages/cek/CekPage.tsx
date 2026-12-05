import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { formatMoney, type CariKart, type Cek } from '@muhasebe/shared';
import { PageHeader } from '@/components/PageHeader';
import { Button, bugunISO, formatTarih, inputClass } from '@/components/form';
import { DahaFazlaGoster, useKademeli } from '@/components/islem/KademeliListe';
import { useIslemKisayollari } from '@/components/islem/useIslemKisayollari';
import { Kbd } from '@/components/Kbd';
import { kisayolMetni } from '@/lib/kisayol';
import { KISAYOL } from '@/lib/kisayolHaritasi';
import { ArrowDownLeftIcon, ArrowUpRightIcon, CheckIcon, ChequeIcon, SearchIcon } from '@/components/icons';
import { BelgeIsareti, useSilme } from '@/components/silme/SilmeProvider';
import { useCariStore } from '@/data/cariStore';
import { IslemSimge, cariAdi, trCompare, trLower } from '../cari/cariUi';
import { CekCikisModal, CekGirisModal } from '../cari/forms/CekModal';
import { KasaIslemModal } from '../kasa/forms/KasaIslemModal';
import { CariSecModal } from './forms/CariSecModal';
import { DurumRozet, KalanGun, VADE_DILIMLERI, VADE_DILIM_ETIKET, acikMi, vadeDilimi, vadeSinirlari, type VadeDilimi } from './cekUi';

type Sekme = 'tumu' | 'tahsil' | 'odenecek' | 'ciro' | 'kapanan';
const SEKMELER: { key: Sekme; label: string; aciklama: string; filtre: (c: Cek) => boolean }[] = [
  { key: 'tumu', label: 'Tüm çekler', aciklama: 'Alınan ve verilen bütün çekler', filtre: () => true },
  { key: 'tahsil', label: 'Tahsil edilecekler', aciklama: 'Müşterilerden alınan, portföydeki çekler', filtre: (c) => !c.kendiCekimiz && c.durum === 'portfoy' },
  { key: 'odenecek', label: 'Ödenecek çekler', aciklama: 'Verdiğimiz, henüz ödenmemiş kendi çeklerimiz', filtre: (c) => c.kendiCekimiz && c.durum === 'verildi' },
  { key: 'ciro', label: 'Ciro edilenler', aciklama: 'Portföyden başka cariye ciro edilen çekler', filtre: (c) => c.durum === 'ciro' },
  { key: 'kapanan', label: 'Tahsil / ödenmiş', aciklama: 'Tahsil edilmiş, ödenmiş ya da iade alınmış, kapanmış çekler', filtre: (c) => c.durum === 'tahsil' || c.durum === 'odendi' || c.durum === 'iade' },
];
const SEKME_KEYS = SEKMELER.map((s) => s.key);

type Gorunum = 'liste' | 'cari' | 'vade';
const GORUNUMLER: [Gorunum, string][] = [
  ['liste', 'Liste'],
  ['cari', 'Cariye göre'],
  ['vade', 'Vadeye göre'],
];

type Sira = 'vade-artan' | 'vade-azalan' | 'tutar-azalan' | 'tutar-artan';
const SIRALAR: [Sira, string][] = [
  ['vade-artan', 'Vade: yakından uzağa'],
  ['vade-azalan', 'Vade: uzaktan yakına'],
  ['tutar-azalan', 'Tutar: büyükten küçüğe'],
  ['tutar-artan', 'Tutar: küçükten büyüğe'],
];
const SIRALA: Record<Sira, (a: Cek, b: Cek) => number> = {
  'vade-artan': (a, b) => a.vadeTarihi.localeCompare(b.vadeTarihi) || b.tutar - a.tutar,
  'vade-azalan': (a, b) => b.vadeTarihi.localeCompare(a.vadeTarihi) || b.tutar - a.tutar,
  'tutar-azalan': (a, b) => b.tutar - a.tutar || a.vadeTarihi.localeCompare(b.vadeTarihi),
  'tutar-artan': (a, b) => a.tutar - b.tutar || a.vadeTarihi.localeCompare(b.vadeTarihi),
};

/** Çekin asıl ilgili carisi: alınan çekte alındığı, kendi çekimizde verildiği cari. */
const ilgiliCariId = (c: Cek) => (c.kendiCekimiz ? c.verilenCariId : c.alinanCariId);

type Islem =
  | { tur: 'cek-tahsilat' | 'cek-odeme'; cekId: string }
  | { tur: 'cari-sec'; amac: 'giris' | 'cikis' | 'ciro'; cekId?: string }
  | { tur: 'giris'; cari: CariKart }
  | { tur: 'cikis'; cari: CariKart; cekId?: string };

export function CekPage() {
  const store = useCariStore();
  const silme = useSilme();
  const [params, setParams] = useSearchParams();
  const [islem, setIslem] = useState<Islem | null>(null);
  const [bildirim, setBildirim] = useState<string | null>(null);
  const araRef = useRef<HTMLInputElement>(null);

  const sekmeParam = params.get('sekme') as Sekme | null;
  const sekme: Sekme = sekmeParam && SEKME_KEYS.includes(sekmeParam) ? sekmeParam : 'tumu';
  const vadeParam = params.get('vade') as VadeDilimi | null;
  const vade: VadeDilimi | '' = vadeParam && VADE_DILIMLERI.includes(vadeParam) ? vadeParam : '';
  const cariId = params.get('cari') ?? '';
  const gorunum = (GORUNUMLER.find(([k]) => k === params.get('gorunum'))?.[0] ?? 'liste') as Gorunum;
  const sira = (SIRALAR.find(([k]) => k === params.get('sira'))?.[0] ?? 'vade-artan') as Sira;
  const q = params.get('q') ?? '';

  const guncelle = useCallback(
    (degisim: Record<string, string>) =>
      setParams(
        (p) => {
          const yeni = new URLSearchParams(p);
          for (const [k, v] of Object.entries(degisim)) {
            if (v) yeni.set(k, v);
            else yeni.delete(k);
          }
          return yeni;
        },
        { replace: true },
      ),
    [setParams],
  );

  useEffect(() => {
    if (!bildirim) return;
    const t = setTimeout(() => setBildirim(null), 3500);
    return () => clearTimeout(t);
  }, [bildirim]);

  const sinir = useMemo(() => vadeSinirlari(bugunISO()), []);
  const dilim = useCallback((c: Cek) => vadeDilimi(c, sinir), [sinir]);
  const cekler = store.cekler;

  // Özet rakamlar (filtrelerden bağımsız).
  const ozet = useMemo(() => {
    const tahsil = cekler.filter(SEKMELER[1]!.filtre);
    const odenecek = cekler.filter(SEKMELER[2]!.filtre);
    const ciro = cekler.filter(SEKMELER[3]!.filtre);
    const top = (l: Cek[]) => l.reduce((t, c) => t + c.tutar, 0);
    const gecmisTahsil = tahsil.filter((c) => dilim(c) === 'gecmis');
    const gecmisOdenecek = odenecek.filter((c) => dilim(c) === 'gecmis');
    const haftaTahsil = tahsil.filter((c) => dilim(c) === 'hafta');
    const haftaOdenecek = odenecek.filter((c) => dilim(c) === 'hafta');
    return {
      tahsil: { adet: tahsil.length, tutar: top(tahsil), gecmis: top(gecmisTahsil), gecmisAdet: gecmisTahsil.length },
      odenecek: { adet: odenecek.length, tutar: top(odenecek), gecmis: top(gecmisOdenecek), gecmisAdet: gecmisOdenecek.length },
      ciro: { adet: ciro.length, tutar: top(ciro) },
      hafta: { tahsil: top(haftaTahsil), odenecek: top(haftaOdenecek), adet: haftaTahsil.length + haftaOdenecek.length },
      net: top(tahsil) - top(odenecek),
    };
  }, [cekler, dilim]);

  // Çeki olan cariler (filtre listesi).
  const cekCarileri = useMemo(() => {
    const ids = new Set<string>();
    for (const c of cekler) {
      if (c.alinanCariId) ids.add(c.alinanCariId);
      if (c.verilenCariId) ids.add(c.verilenCariId);
    }
    return [...ids]
      .map((id) => store.cariById(id))
      .filter((c): c is CariKart => !!c)
      .sort((a, b) => trCompare(cariAdi(a), cariAdi(b)));
  }, [cekler, store]);

  const sekmeTanim = SEKMELER.find((s) => s.key === sekme)!;
  const sekmedeki = cekler.filter(sekmeTanim.filtre);
  const s = trLower(q.trim());
  const gorunen = sekmedeki
    .filter((c) => !vade || dilim(c) === vade)
    .filter((c) => !cariId || c.alinanCariId === cariId || c.verilenCariId === cariId)
    .filter((c) => {
      if (!s) return true;
      const a = store.cariById(c.alinanCariId);
      const v = store.cariById(c.verilenCariId);
      return trLower(`${c.cekNo} ${c.banka} ${c.sube ?? ''} ${c.kesideci} ${a ? cariAdi(a) : ''} ${v ? cariAdi(v) : ''}`).includes(s);
    })
    .sort(SIRALA[sira]);

  const toplam = gorunen.reduce((t, c) => t + c.tutar, 0);
  const alinanToplam = gorunen.filter((c) => !c.kendiCekimiz).reduce((t, c) => t + c.tutar, 0);
  const kendiToplam = toplam - alinanToplam;

  // Gruplama.
  const gruplar: { key: string; baslik: ReactNode; cekler: Cek[] }[] = useMemo(() => {
    if (gorunum === 'liste') return [{ key: 'hepsi', baslik: null, cekler: gorunen }];
    if (gorunum === 'vade') {
      const sirali = sira === 'vade-azalan' ? [...VADE_DILIMLERI].reverse() : VADE_DILIMLERI;
      return sirali
        .map((d) => ({ key: d, baslik: <VadeBaslik dilim={d} sinir={sinir} />, cekler: gorunen.filter((c) => dilim(c) === d) }))
        .filter((g) => g.cekler.length);
    }
    const m = new Map<string, Cek[]>();
    for (const c of gorunen) {
      const id = ilgiliCariId(c) ?? '';
      m.set(id, [...(m.get(id) ?? []), c]);
    }
    return [...m.entries()]
      .map(([id, l]) => {
        const cari = store.cariById(id || undefined);
        return {
          key: id || 'yok',
          ad: cari ? cariAdi(cari) : '',
          baslik: cari ? (
            <Link to={`/cari/${cari.id}`} className="hover:text-brand-700 hover:underline">
              {cariAdi(cari)} <span className="font-mono text-xs font-normal text-slate-500">{cari.kod}</span>
            </Link>
          ) : (
            <span className="text-slate-500">Cari belirtilmemiş</span>
          ),
          cekler: l,
        };
      })
      .sort((a, b) => (!a.ad ? 1 : !b.ad ? -1 : trCompare(a.ad, b.ad)));
  }, [gorunum, gorunen, sira, sinir, dilim, store]);

  const kademeli = useKademeli(gorunen, `${sekme}|${vade}|${cariId}|${q}|${sira}|${gorunum}`);
  // Kademeli gösterim gruplar üzerinde: toplamlar/sayılar tüm çekler, satırlar yalnızca gösterilen kadar.
  const gorunenGruplar = useMemo(() => {
    let butce = kademeli.parca.length;
    return gruplar
      .map((g) => {
        const gosterilen = g.cekler.slice(0, Math.max(0, butce));
        butce -= gosterilen.length;
        return { ...g, gosterilen };
      })
      .filter((g) => g.gosterilen.length);
  }, [gruplar, kademeli.parca.length]);

  const kasaId = store.varsayilanKasa?.id;
  const kapat = useCallback(() => setIslem(null), []);
  const kaydedildi = useCallback((m: string) => {
    setIslem(null);
    setBildirim(m);
  }, []);

  useIslemKisayollari<'giris' | 'cikis'>({
    etkin: !islem,
    islemler: { giris: KISAYOL.cekGiris, cikis: KISAYOL.cekCikis },
    islemAc: (amac) => setIslem({ tur: 'cari-sec', amac }),
    yeni: () => setIslem({ tur: 'cari-sec', amac: 'giris' }),
    ara: () => araRef.current?.focus(),
  });

  /** Kapanmış çekin kasa kaydı (tahsil/ödeme fişi). */
  const kapanisKaydi = (c: Cek) => store.kasaHareketleri.find((h) => h.cekId === c.id && (h.islemTuru === 'cek-tahsilat' || h.islemTuru === 'cek-odeme'));

  function cariBilgisi(c: Cek, kisa = false) {
    const alinan = store.cariById(c.alinanCariId);
    const verilen = store.cariById(c.verilenCariId);
    const lnk = (k: CariKart) => (
      <Link to={`/cari/${k.id}`} className="font-medium text-brand-600 hover:underline">
        {cariAdi(k)}
      </Link>
    );
    if (c.kendiCekimiz) return verilen ? <>Verilen: {lnk(verilen)}</> : <span className="text-slate-400">—</span>;
    return (
      <>
        {alinan ? <>Alınan: {lnk(alinan)}</> : <span className="text-slate-500">Alınan: cari belirtilmemiş</span>}
        {verilen && (
          <>
            {kisa ? ' · ' : <br />}
            Ciro: {lnk(verilen)}
          </>
        )}
      </>
    );
  }

  function islemler(c: Cek) {
    if (!c.kendiCekimiz && c.durum === 'portfoy')
      return (
        <div className="flex justify-end gap-1.5">
          <SatirDugme disabled={!kasaId} onClick={() => setIslem({ tur: 'cek-tahsilat', cekId: c.id })}>
            Tahsil et
          </SatirDugme>
          <SatirDugme onClick={() => setIslem({ tur: 'cari-sec', amac: 'ciro', cekId: c.id })}>Ciro et</SatirDugme>
        </div>
      );
    if (c.kendiCekimiz && c.durum === 'verildi')
      return (
        <div className="flex justify-end">
          <SatirDugme disabled={!kasaId} onClick={() => setIslem({ tur: 'cek-odeme', cekId: c.id })}>
            Öde
          </SatirDugme>
        </div>
      );
    const kayit = kapanisKaydi(c);
    if (kayit)
      return (
        <p className="text-right text-xs text-slate-500">
          {formatTarih(kayit.tarih)} · <span className="font-mono">{kayit.belgeNo}</span>
        </p>
      );
    return null;
  }

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="Çek"
        description="Alınan ve verilen çekler, portföy ve vade takibi"
        actions={
          <>
            <Button variant="secondary" onClick={() => setIslem({ tur: 'cari-sec', amac: 'cikis' })} title={`Çek çıkışı (${kisayolMetni(KISAYOL.cekCikis)})`} aria-keyshortcuts={kisayolMetni(KISAYOL.cekCikis)}>
              <ArrowUpRightIcon className="size-4" />
              Çek çıkışı
              <Kbd kisayol={KISAYOL.cekCikis} className="hidden pointer-fine:inline-flex" />
            </Button>
            <Button onClick={() => setIslem({ tur: 'cari-sec', amac: 'giris' })} title={`Çek girişi (${kisayolMetni(KISAYOL.cekGiris)} veya ${kisayolMetni(KISAYOL.yeni)})`} aria-keyshortcuts={`${kisayolMetni(KISAYOL.cekGiris)} ${kisayolMetni(KISAYOL.yeni)}`}>
              <ArrowDownLeftIcon className="size-4" />
              Çek girişi
              <Kbd kisayol={KISAYOL.cekGiris} className="hidden pointer-fine:inline-flex" />
            </Button>
          </>
        }
      />

      {/* Özet kartları */}
      <section aria-label="Çek özeti" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <OzetKart
          baslik="Tahsil edilecek"
          tone="from-teal-400 to-emerald-500"
          icon={<ArrowDownLeftIcon className="size-[18px]" />}
          tutar={formatMoney(ozet.tahsil.tutar)}
          alt={`${ozet.tahsil.adet} çek portföyde`}
          uyari={ozet.tahsil.gecmisAdet ? `${ozet.tahsil.gecmisAdet} çekin vadesi geçti · ${formatMoney(ozet.tahsil.gecmis)}` : undefined}
          onClick={() => guncelle({ sekme: 'tahsil', vade: '' })}
          secili={sekme === 'tahsil'}
        />
        <OzetKart
          baslik="Ödenecek"
          tone="from-amber-400 to-orange-500"
          icon={<ArrowUpRightIcon className="size-[18px]" />}
          tutar={formatMoney(ozet.odenecek.tutar)}
          alt={`${ozet.odenecek.adet} kendi çekimiz`}
          uyari={ozet.odenecek.gecmisAdet ? `${ozet.odenecek.gecmisAdet} çekin vadesi geçti · ${formatMoney(ozet.odenecek.gecmis)}` : undefined}
          onClick={() => guncelle({ sekme: 'odenecek', vade: '' })}
          secili={sekme === 'odenecek'}
        />
        <OzetKart
          baslik="Bu hafta vadesi gelen"
          tone="from-sky-500 to-indigo-500"
          icon={<ChequeIcon className="size-[18px]" />}
          tutar={
            <span className="flex flex-col text-sm leading-snug sm:flex-row sm:flex-wrap sm:gap-x-1.5 sm:text-base">
              <span className="text-emerald-700">+{formatMoney(ozet.hafta.tahsil)}</span>
              <span className="hidden text-slate-300 sm:inline">/</span>
              <span className="text-rose-700">−{formatMoney(ozet.hafta.odenecek)}</span>
            </span>
          }
          alt={`${ozet.hafta.adet} çek · ${formatTarih(sinir.bugun)} – ${formatTarih(sinir.haftaSonu)}`}
          onClick={() => guncelle({ vade: 'hafta' })}
          secili={vade === 'hafta'}
        />
        <OzetKart
          baslik="Net çek pozisyonu"
          tone="from-violet-500 to-fuchsia-500"
          icon={<ChequeIcon className="size-[18px]" />}
          tutar={<span className={ozet.net < 0 ? 'text-rose-700' : 'text-emerald-700'}>{formatMoney(ozet.net)}</span>}
          alt={`Ciroda: ${formatMoney(ozet.ciro.tutar)} (${ozet.ciro.adet} çek)`}
          onClick={() => guncelle({ sekme: 'ciro', vade: '' })}
          secili={sekme === 'ciro'}
        />
      </section>

      {/* Sekmeler */}
      <div role="tablist" aria-label="Çek listeleri" className="-mx-1 mt-5 flex gap-2 overflow-x-auto px-1 pb-1">
        {SEKMELER.map((t) => {
          const l = cekler.filter(t.filtre);
          const secili = t.key === sekme;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={secili}
              title={t.aciklama}
              onClick={() => guncelle({ sekme: t.key === 'tumu' ? '' : t.key })}
              className={`shrink-0 rounded-2xl border px-4 py-2 text-left transition ${
                secili ? 'border-brand-500 bg-white ring-4 ring-brand-500/10' : 'border-slate-200 bg-white/60 hover:bg-white'
              }`}
            >
              <span className={`block text-sm font-medium ${secili ? 'text-brand-700' : 'text-slate-800'}`}>
                {t.label} <span className="font-normal text-slate-400">({l.length})</span>
              </span>
              <span className="block text-xs text-slate-500 tabular-nums">{formatMoney(l.reduce((s2, c) => s2 + c.tutar, 0))}</span>
            </button>
          );
        })}
      </div>

      {/* Liste */}
      <section className="mt-3 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <div className="space-y-3 border-b border-slate-100 px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex max-w-full gap-1.5 overflow-x-auto" aria-label="Vade filtresi">
              {(['', ...VADE_DILIMLERI] as const).map((d) => {
                const adet = d ? sekmedeki.filter((c) => dilim(c) === d).length : sekmedeki.length;
                if (d === 'kapandi' && adet === 0 && vade !== d) return null;
                return (
                  <button
                    key={d || 'hepsi'}
                    type="button"
                    onClick={() => guncelle({ vade: d })}
                    aria-pressed={vade === d}
                    className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium ${
                      vade === d ? (d === 'gecmis' ? 'bg-rose-600 text-white' : 'bg-slate-900 text-white') : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {d ? VADE_DILIM_ETIKET[d] : 'Tüm vadeler'} <span className="opacity-60">{adet}</span>
                  </button>
                );
              })}
            </div>
            <div className="flex gap-1 rounded-xl bg-slate-100 p-1 xl:ml-auto" role="group" aria-label="Görünüm">
              {GORUNUMLER.map(([k, l]) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={gorunum === k}
                  onClick={() => guncelle({ gorunum: k === 'liste' ? '' : k })}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium ${gorunum === k ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>
          <div className="grid gap-2 sm:grid-cols-[1fr_14rem_14rem]">
            <label className="relative block">
              <span className="sr-only">Çeklerde ara</span>
              <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
              <input ref={araRef} aria-keyshortcuts="/" type="search" className={`${inputClass} py-1.5 pl-9`} placeholder="Çek no, banka, keşideci, cari…" value={q} onChange={(e) => guncelle({ q: e.target.value })} />
            </label>
            <label className="block">
              <span className="sr-only">Cari</span>
              <select className={`${inputClass} py-1.5`} value={cariId} onChange={(e) => guncelle({ cari: e.target.value })}>
                <option value="">Tüm cariler</option>
                {cekCarileri.map((c) => (
                  <option key={c.id} value={c.id}>
                    {cariAdi(c)}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="sr-only">Sıralama</span>
              <select className={`${inputClass} py-1.5`} value={sira} onChange={(e) => guncelle({ sira: e.target.value === 'vade-artan' ? '' : e.target.value })}>
                {SIRALAR.map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {gorunen.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-slate-500">Seçilen ölçütlere uygun çek yok.</p>
        ) : (
          <>
            <table className="hidden w-full text-sm md:table">
              <thead className="bg-slate-50/70 text-left text-xs text-slate-500">
                <tr>
                  <th className="py-2.5 pl-4 font-medium">Vade</th>
                  <th className="px-3 py-2.5 font-medium">Çek</th>
                  <th className="px-3 py-2.5 font-medium">Cari</th>
                  <th className="px-3 py-2.5 font-medium">Durum</th>
                  <th className="px-3 py-2.5 text-right font-medium">Tutar</th>
                  <th className="py-2.5 pr-4 text-right font-medium">
                    <span className="sr-only">İşlem</span>
                  </th>
                </tr>
              </thead>
              {gorunenGruplar.map((g) => (
                <tbody key={g.key} className="divide-y divide-slate-100 border-t border-slate-100">
                  {g.baslik && (
                    <tr className="bg-slate-50/80">
                      <td colSpan={4} className="py-2 pl-4 text-sm font-semibold text-slate-800">
                        {g.baslik} <span className="ml-1 text-xs font-normal text-slate-500">({g.cekler.length} çek)</span>
                      </td>
                      <td className="px-3 py-2 text-right text-sm font-semibold text-slate-900 tabular-nums">{formatMoney(g.cekler.reduce((t, c) => t + c.tutar, 0))}</td>
                      <td className="pr-4" />
                    </tr>
                  )}
                  {g.gosterilen.map((c) => (
                    <tr key={c.id} {...silme.hedef({ tur: 'cek', id: c.id })} className={`hover:bg-slate-50/60 ${dilim(c) === 'gecmis' ? 'bg-rose-50/40' : ''}`}>
                      <td className="py-2.5 pl-4 whitespace-nowrap">
                        <p className="text-slate-800 tabular-nums">{formatTarih(c.vadeTarihi)}</p>
                        {acikMi(c) && <KalanGun vade={c.vadeTarihi} bugun={sinir.bugun} />}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <IslemSimge tur={c.kendiCekimiz ? 'cek-cikis' : 'cek-giris'} className="size-8" />
                          <div className="min-w-0">
                            <p className="font-medium whitespace-nowrap text-slate-900">
                              {c.banka}
                              {c.sube ? <span className="font-normal text-slate-500"> · {c.sube}</span> : null} · <span className="font-mono">No {c.cekNo}</span>
                              <BelgeIsareti islemId={store.hedefIslemId({ tur: 'cek', id: c.id })} className="ml-1" />
                            </p>
                            <p className="truncate text-xs text-slate-500">
                              {c.kendiCekimiz ? 'Kendi çekimiz' : `Keşideci: ${c.kesideci}`}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-xs text-slate-600">{cariBilgisi(c)}</td>
                      <td className="px-3 py-2.5">
                        <DurumRozet durum={c.durum} />
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold whitespace-nowrap text-slate-900 tabular-nums">{formatMoney(c.tutar)}</td>
                      <td className="py-2.5 pr-4">{islemler(c)}</td>
                    </tr>
                  ))}
                </tbody>
              ))}
              <tfoot className="border-t border-slate-200 bg-slate-50/70 text-sm text-slate-900">
                <tr>
                  <td className="py-3 pl-4 font-semibold" colSpan={4}>
                    Listelenen toplam <span className="font-normal text-slate-500">({gorunen.length} çek)</span>
                    {alinanToplam > 0 && kendiToplam > 0 && (
                      <span className="ml-3 text-xs font-normal text-slate-500">
                        Alınan {formatMoney(alinanToplam)} · Kendi çekimiz {formatMoney(kendiToplam)}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-3 text-right font-semibold tabular-nums">{formatMoney(toplam)}</td>
                  <td className="pr-4" />
                </tr>
              </tfoot>
            </table>
            <div className="hidden md:block">
              <DahaFazlaGoster kalan={kademeli.kalan} onClick={kademeli.dahaFazla} />
            </div>

            {/* Mobil */}
            <div className="md:hidden">
              {gorunenGruplar.map((g) => (
                <div key={g.key}>
                  {g.baslik && (
                    <div className="flex items-center justify-between gap-2 border-y border-slate-100 bg-slate-50/80 px-4 py-2 text-sm font-semibold text-slate-800">
                      <span className="min-w-0 truncate">
                        {g.baslik} <span className="text-xs font-normal text-slate-500">({g.cekler.length})</span>
                      </span>
                      <span className="tabular-nums">{formatMoney(g.cekler.reduce((t, c) => t + c.tutar, 0))}</span>
                    </div>
                  )}
                  <ul className="divide-y divide-slate-100">
                    {g.gosterilen.map((c) => (
                      <li key={c.id} {...silme.hedef({ tur: 'cek', id: c.id })} className={`px-4 py-3 ${dilim(c) === 'gecmis' ? 'bg-rose-50/40' : ''}`}>
                        <div className="flex items-start gap-3">
                          <IslemSimge tur={c.kendiCekimiz ? 'cek-cikis' : 'cek-giris'} className="size-9" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-slate-900">
                              {c.banka} · <span className="font-mono">No {c.cekNo}</span>
                              <BelgeIsareti islemId={store.hedefIslemId({ tur: 'cek', id: c.id })} className="ml-1" />
                            </p>
                            <p className="truncate text-xs text-slate-500">{cariBilgisi(c, true)}</p>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                              <DurumRozet durum={c.durum} />
                              {acikMi(c) && <KalanGun vade={c.vadeTarihi} bugun={sinir.bugun} />}
                            </div>
                          </div>
                          <div className="text-right">
                            <p className="text-sm font-semibold text-slate-900 tabular-nums">{formatMoney(c.tutar)}</p>
                            <p className="text-[11px] text-slate-500">Vade {formatTarih(c.vadeTarihi)}</p>
                          </div>
                        </div>
                        {(acikMi(c) || kapanisKaydi(c)) && <div className="mt-2">{islemler(c)}</div>}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              <DahaFazlaGoster kalan={kademeli.kalan} onClick={kademeli.dahaFazla} />
              <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/70 px-4 py-3 text-sm font-semibold text-slate-900">
                <span>
                  Toplam <span className="font-normal text-slate-500">({gorunen.length} çek)</span>
                </span>
                <span className="tabular-nums">{formatMoney(toplam)}</span>
              </div>
            </div>
          </>
        )}
      </section>

      {/* Modallar */}
      {islem?.tur === 'cek-tahsilat' || islem?.tur === 'cek-odeme'
        ? kasaId && <KasaIslemModal tur={islem.tur} kasaId={kasaId} cekId={islem.cekId} onClose={kapat} onSaved={kaydedildi} />
        : null}
      {islem?.tur === 'cari-sec' && (
        <CariSecModal
          title={islem.amac === 'giris' ? 'Çek girişi' : islem.amac === 'ciro' ? 'Çeki ciro et' : 'Çek çıkışı'}
          subtitle={
            islem.amac === 'giris' ? 'Çeki aldığımız cariyi seçin (cari alacaklanır)' : islem.amac === 'ciro' ? 'Çekin ciro edileceği cariyi seçin (cari borçlanır)' : 'Çeki verdiğimiz cariyi seçin (cari borçlanır)'
          }
          icon={<IslemSimge tur={islem.amac === 'giris' ? 'cek-giris' : 'cek-cikis'} className="size-10" />}
          onClose={kapat}
          onSelect={(id) => {
            const cari = store.cariById(id);
            if (!cari) return;
            setIslem(islem.amac === 'giris' ? { tur: 'giris', cari } : { tur: 'cikis', cari, cekId: islem.cekId });
          }}
        />
      )}
      {islem?.tur === 'giris' && <CekGirisModal cari={islem.cari} onClose={kapat} onSaved={kaydedildi} />}
      {islem?.tur === 'cikis' && <CekCikisModal cari={islem.cari} cekId={islem.cekId} onClose={kapat} onSaved={kaydedildi} />}

      {bildirim && (
        <div role="status" className="login-enter fixed bottom-5 left-1/2 z-[60] flex -translate-x-1/2 items-center gap-2 rounded-full bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-xl">
          <span className="grid size-5 place-items-center rounded-full bg-emerald-500">
            <CheckIcon className="size-3.5" />
          </span>
          {bildirim}
        </div>
      )}
    </div>
  );
}

function VadeBaslik({ dilim, sinir }: { dilim: VadeDilimi; sinir: ReturnType<typeof vadeSinirlari> }) {
  const aralik: Record<VadeDilimi, string> = {
    gecmis: `${formatTarih(sinir.bugun)} öncesi`,
    hafta: `${formatTarih(sinir.bugun)} – ${formatTarih(sinir.haftaSonu)}`,
    ay: `– ${formatTarih(sinir.aySonu)}`,
    'gelecek-ay': `– ${formatTarih(sinir.gelecekAySonu)}`,
    ileri: `${formatTarih(sinir.gelecekAySonu)} sonrası`,
    kapandi: 'tahsil edilmiş, ödenmiş ya da ciro edilmiş',
  };
  return (
    <span className={dilim === 'gecmis' ? 'text-rose-700' : ''}>
      {VADE_DILIM_ETIKET[dilim]} <span className="text-xs font-normal text-slate-500">{aralik[dilim]}</span>
    </span>
  );
}

function SatirDugme({ children, onClick, disabled }: { children: ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="rounded-lg bg-white px-2.5 py-1 text-xs font-medium whitespace-nowrap text-slate-700 ring-1 ring-slate-200 transition ring-inset hover:text-brand-700 hover:ring-brand-500/40 disabled:cursor-not-allowed disabled:text-slate-400"
    >
      {children}
    </button>
  );
}

function OzetKart({
  baslik,
  tone,
  icon,
  tutar,
  alt,
  uyari,
  onClick,
  secili,
}: {
  baslik: string;
  tone: string;
  icon: ReactNode;
  tutar: ReactNode;
  alt: string;
  uyari?: string;
  onClick: () => void;
  secili: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={secili}
      className={`min-w-0 rounded-2xl border bg-white p-4 text-left shadow-sm transition hover:border-brand-500/40 ${secili ? 'border-brand-500 ring-4 ring-brand-500/10' : 'border-slate-200/80'}`}
    >
      <div className="flex items-center gap-2.5">
        <span className={`grid size-8 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white shadow-sm ${tone}`}>{icon}</span>
        <p className="text-xs leading-tight font-medium text-slate-500">{baslik}</p>
      </div>
      <div className="mt-2 text-base font-semibold break-words text-slate-900 tabular-nums sm:text-lg">{tutar}</div>
      <p className="text-xs text-slate-500">{alt}</p>
      {uyari && <p className="mt-1 text-xs font-medium text-rose-600">{uyari}</p>}
    </button>
  );
}

