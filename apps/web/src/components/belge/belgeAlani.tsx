/**
 * İşlem formlarındaki belge ekleme alanı.
 *
 * Kullanım (form içinde):
 *   const belge = useBelgeAlani([{ tur: 'fatura', etiket: 'Fatura görüntüsü / dosyası' }]);
 *   ...{belge.alan}...
 *   await belge.kaydet(() => store.faturaKaydet(g));   // kayıt + seçilen belgeler birlikte
 *
 * Dosyalar önce dosya deposuna yazılır, ardından kayıt yapılır ve belgeler yazılan işleme (`islemId`) bağlanır.
 * Kayıt hata verirse yazılan dosyalar geri alınır. Düzenleme kipinde işlemin mevcut belgeleri gösterilir;
 * kaldırılanlar Son Silinenler'e gider.
 */
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import {
  BELGE_ISLEM_MAKS,
  BELGE_KABUL_ACCEPT,
  belgeDosyaHatasi,
  belgeMime,
  belgeResimMi,
  formatBoyut,
  type BelgeKaydi,
  type BelgeTuru,
} from '@muhasebe/shared';
import { useDuzenlenenIslem, useHamDepo, type State } from '@/data/cariStore';
import { useAuth } from '@/auth/AuthContext';
import { belgeDeposu, belgeDosyasiOku, resimKucult } from '@/lib/belgeDeposu';
import { CameraIcon, CloseIcon, FileIcon, PaperclipIcon } from '@/components/icons';

export interface BelgeSlot {
  tur: BelgeTuru;
  etiket: string;
}

interface Taslak {
  key: string;
  tur: BelgeTuru;
  dosya: File;
}

let sira = 0;
const yeniBelgeId = () => `b-${Date.now().toString(36)}-${(sira++).toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

/** Seçilen dosyaları (gerekirse küçültüp) dosya deposuna yazar; bağlanmamış belge bilgisi döner. */
export async function belgeleriHazirla(taslaklar: { tur: BelgeTuru; dosya: File }[], ekleyen: string): Promise<Omit<BelgeKaydi, 'islemId'>[]> {
  const hazir: Omit<BelgeKaydi, 'islemId'>[] = [];
  try {
    for (const t of taslaklar) {
      const blob = await resimKucult(t.dosya);
      const id = yeniBelgeId();
      await belgeDeposu.kaydet(id, blob);
      const mime = blob.type || belgeMime(t.dosya.name, t.dosya.type);
      const ad = blob !== t.dosya && mime === 'image/jpeg' ? t.dosya.name.replace(/\.(png|webp|jpe?g)$/i, '') + '.jpg' : t.dosya.name;
      hazir.push({ id, tur: t.tur, ad, mime, boyut: blob.size, eklemeZamani: new Date().toISOString(), ekleyen, konum: belgeDeposu.konum });
    }
  } catch (e) {
    belgeleriBirak(hazir);
    throw new Error(`Belge kaydedilemedi: ${e instanceof Error ? e.message : String(e)}`);
  }
  return hazir;
}

/** Hiçbir işleme bağlanmamış dosyaları depodan kaldırır. */
export function belgeleriBirak(hazir: { id: string }[]) {
  for (const b of hazir) void belgeDeposu.kaldir(b.id).catch(() => undefined);
}

export const kullaniciAdi = (k: { adSoyad?: string; eposta?: string } | null | undefined) => k?.adSoyad || k?.eposta || 'Bilinmeyen kullanıcı';

/** İşlemin türüne göre önerilen belge alanları (sağ tık → Belge ekle). */
export function islemBelgeSlotlari(state: State, islemId: string): BelgeSlot[] {
  if (state.faturalar.some((f) => f.islemId === islemId)) return FATURA_BELGE_SLOTLARI;
  const cari = state.hareketler.find((h) => h.islemId === islemId);
  if (cari?.islemTuru === 'borc-dekontu' || cari?.islemTuru === 'alacak-dekontu' || state.bankaHareketleri.some((h) => h.islemId === islemId))
    return [{ tur: 'dekont', etiket: 'Dekont' }, { tur: 'diger', etiket: 'Diğer belge' }];
  if (cari || state.kasaHareketleri.some((h) => h.islemId === islemId)) return [{ tur: 'makbuz', etiket: 'Fiş / makbuz' }, { tur: 'diger', etiket: 'Diğer belge' }];
  return [{ tur: 'diger', etiket: 'Belge' }];
}

export const FATURA_BELGE_SLOTLARI: BelgeSlot[] = [
  { tur: 'fatura', etiket: 'Fatura görüntüsü / dosyası' },
  { tur: 'irsaliye', etiket: 'İrsaliye görüntüsü / dosyası' },
];

interface Secenek {
  /** Belgeler bu işleme bağlanır (verilmezse düzenlenen işlem ya da kaydın yazdığı yeni işlem). */
  islemId?: string;
  /** Alan başlığı; varsayılan "Belge ekle". */
  baslik?: string;
  /** Başlık altındaki açıklama. */
  aciklama?: string;
}

export function useBelgeAlani(slotlar: BelgeSlot[], secenek: Secenek = {}) {
  const ham = useHamDepo();
  const duzenlenen = useDuzenlenenIslem();
  const { kullanici } = useAuth();
  const hedefIslem = secenek.islemId ?? duzenlenen;
  const [yeniler, setYeniler] = useState<Taslak[]>([]);
  const [kaldirilan, setKaldirilan] = useState<string[]>([]);
  const [hata, setHata] = useState('');
  const mesgul = useRef(false);
  const mevcut = hedefIslem ? ham.state.belgeler.filter((b) => b.islemId === hedefIslem && !kaldirilan.includes(b.id)) : [];

  const dosyaEkle = (tur: BelgeTuru, liste: FileList | null) => {
    if (!liste?.length) return;
    const hatalar: string[] = [];
    const eklenecek: Taslak[] = [];
    for (const dosya of Array.from(liste)) {
      const h = belgeDosyaHatasi({ ad: dosya.name, mime: dosya.type, boyut: dosya.size });
      if (h) hatalar.push(h);
      else eklenecek.push({ key: yeniBelgeId(), tur, dosya });
    }
    const yer = BELGE_ISLEM_MAKS - mevcut.length - yeniler.length;
    if (eklenecek.length > yer) hatalar.push(`Bir işleme en fazla ${BELGE_ISLEM_MAKS} belge eklenebilir.`);
    setYeniler((x) => [...x, ...eklenecek.slice(0, Math.max(0, yer))]);
    setHata(hatalar.join(' '));
  };

  /** Kaydı yapar ve seçilen belgeleri yazılan işleme bağlar. Hata olursa fırlatır (form gösterir). */
  async function kaydet(fn: () => void): Promise<void> {
    if (mesgul.current) return new Promise(() => undefined); // ikinci tıklama yok sayılır
    mesgul.current = true;
    try {
      const ekleyen = kullaniciAdi(kullanici);
      const hazir = yeniler.length ? await belgeleriHazirla(yeniler, ekleyen) : [];
      let islemId: string | undefined;
      try {
        const yakalanan = ham.islemYakala(fn);
        islemId = hedefIslem ?? yakalanan;
      } catch (e) {
        belgeleriBirak(hazir);
        throw e;
      }
      if (islemId && hazir.length) ham.dispatch({ type: 'belge-ekle', belgeler: hazir.map((b) => ({ ...b, islemId })) });
      else belgeleriBirak(hazir);
      for (const id of kaldirilan) {
        try {
          ham.store.belgeSil(id, 'Düzenleme sırasında kaldırıldı', ekleyen);
        } catch {
          /* daha önce silinmiş */
        }
      }
      setYeniler([]);
      setKaldirilan([]);
    } finally {
      mesgul.current = false;
    }
  }

  const alan = (
    <BelgeSecici
      slotlar={slotlar}
      mevcut={mevcut}
      yeniler={yeniler}
      hata={hata}
      baslik={secenek.baslik}
      aciklama={secenek.aciklama}
      onDosya={dosyaEkle}
      onYeniKaldir={(key) => setYeniler((x) => x.filter((t) => t.key !== key))}
      onMevcutKaldir={(id) => setKaldirilan((x) => [...x, id])}
    />
  );
  return { alan, kaydet, secilenSayisi: yeniler.length, degisti: yeniler.length > 0 || kaldirilan.length > 0 };
}

/* ------------------------------------------------------------------ */

function BelgeSecici({
  slotlar,
  mevcut,
  yeniler,
  hata,
  baslik = 'Belge ekle',
  aciklama = 'İsteğe bağlı · resim (JPEG, PNG, WebP) veya PDF · en fazla 10 MB',
  onDosya,
  onYeniKaldir,
  onMevcutKaldir,
}: {
  slotlar: BelgeSlot[];
  mevcut: BelgeKaydi[];
  yeniler: Taslak[];
  hata: string;
  baslik?: string;
  aciklama?: string;
  onDosya: (tur: BelgeTuru, l: FileList | null) => void;
  onYeniKaldir: (key: string) => void;
  onMevcutKaldir: (id: string) => void;
}) {
  const slotTurleri = new Set(slotlar.map((s) => s.tur));
  // Slotu olmayan türdeki mevcut belgeler (ör. sağ tıkla "Diğer" eklenmiş) ilk slotun altında gösterilir.
  const slotunBelgeleri = (s: BelgeSlot, i: number) => mevcut.filter((b) => b.tur === s.tur || (i === 0 && !slotTurleri.has(b.tur)));
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/50 p-3 sm:p-4">
      <div className="flex items-center gap-2">
        <PaperclipIcon className="size-4 text-slate-500" />
        <p className="text-sm font-medium text-slate-700">{baslik}</p>
      </div>
      <p className="mt-0.5 text-xs text-slate-400">{aciklama}</p>
      <div className={`mt-3 grid gap-3 ${slotlar.length > 1 ? 'sm:grid-cols-2' : ''}`}>
        {slotlar.map((s, i) => (
          <SlotAlani
            key={s.tur}
            slot={s}
            mevcut={slotunBelgeleri(s, i)}
            yeniler={yeniler.filter((t) => t.tur === s.tur)}
            onDosya={(l) => onDosya(s.tur, l)}
            onYeniKaldir={onYeniKaldir}
            onMevcutKaldir={onMevcutKaldir}
          />
        ))}
      </div>
      {hata && <p className="mt-2 text-xs text-rose-600">{hata}</p>}
    </div>
  );
}

function SlotAlani({
  slot,
  mevcut,
  yeniler,
  onDosya,
  onYeniKaldir,
  onMevcutKaldir,
}: {
  slot: BelgeSlot;
  mevcut: BelgeKaydi[];
  yeniler: Taslak[];
  onDosya: (l: FileList | null) => void;
  onYeniKaldir: (key: string) => void;
  onMevcutKaldir: (id: string) => void;
}) {
  const dosyaRef = useRef<HTMLInputElement>(null);
  const kameraRef = useRef<HTMLInputElement>(null);
  const sec = (ref: RefObject<HTMLInputElement | null>) => ref.current?.click();
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3">
      <p className="text-xs font-medium text-slate-600">{slot.etiket}</p>
      {(mevcut.length > 0 || yeniler.length > 0) && (
        <ul className="mt-2 space-y-1.5">
          {mevcut.map((b) => (
            <DosyaSatiri key={b.id} ad={b.ad} boyut={b.boyut} mime={b.mime} kaynak={{ belge: b }} etiket="Kayıtlı" onKaldir={() => onMevcutKaldir(b.id)} />
          ))}
          {yeniler.map((t) => (
            <DosyaSatiri key={t.key} ad={t.dosya.name} boyut={t.dosya.size} mime={belgeMime(t.dosya.name, t.dosya.type)} kaynak={{ dosya: t.dosya }} etiket="Yeni" onKaldir={() => onYeniKaldir(t.key)} />
          ))}
        </ul>
      )}
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => sec(dosyaRef)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
        >
          <FileIcon className="size-3.5" />
          Dosya seç
        </button>
        <button
          type="button"
          onClick={() => sec(kameraRef)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 sm:hidden"
        >
          <CameraIcon className="size-3.5" />
          Fotoğraf çek
        </button>
      </div>
      <input
        ref={dosyaRef}
        type="file"
        multiple
        accept={BELGE_KABUL_ACCEPT}
        className="hidden"
        onChange={(e) => {
          onDosya(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={kameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          onDosya(e.target.files);
          e.target.value = '';
        }}
      />
    </div>
  );
}

function DosyaSatiri({
  ad,
  boyut,
  mime,
  kaynak,
  etiket,
  onKaldir,
}: {
  ad: string;
  boyut: number;
  mime: string;
  kaynak: { dosya: Blob } | { belge: BelgeKaydi };
  etiket: string;
  onKaldir: () => void;
}) {
  return (
    <li className="flex items-center gap-2 rounded-xl bg-slate-50 px-2 py-1.5">
      <KucukResim mime={mime} kaynak={kaynak} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-medium text-slate-700" title={ad}>
          {ad}
        </p>
        <p className="text-xs text-slate-400">
          {formatBoyut(boyut)} · {etiket}
        </p>
      </div>
      <button type="button" onClick={onKaldir} aria-label={`${ad} kaldır`} className="dokunma-serbest dokunma-genis grid size-7 shrink-0 place-items-center rounded-full text-slate-400 hover:bg-rose-50 hover:text-rose-600">
        <CloseIcon className="size-4" />
      </button>
    </li>
  );
}

/** Resimse küçük önizleme, PDF ise simge. */
export function KucukResim({ mime, kaynak, className = 'size-9' }: { mime: string; kaynak: { dosya: Blob } | { belge: BelgeKaydi }; className?: string }) {
  const { url } = useBlobUrl(belgeResimMi(mime) ? kaynak : null);
  if (url) return <img src={url} alt="" className={`${className} shrink-0 rounded-md border border-slate-200 bg-white object-cover`} />;
  return (
    <span className={`${className} grid shrink-0 place-items-center rounded-md border border-slate-200 bg-white text-xs font-bold text-rose-600`}>
      {mime === 'application/pdf' ? 'PDF' : <FileIcon className="size-4 text-slate-400" />}
    </span>
  );
}

/** Dosya ya da kayıtlı belge için geçici adres (bileşen kalkınca bırakılır). `yok`: dosya depoda bulunamadı. */
export function useBlobUrl(kaynak: { dosya: Blob } | { belge: BelgeKaydi } | null): { url: string | null; yok: boolean } {
  const [durum, setDurum] = useState<{ url: string | null; yok: boolean }>({ url: null, yok: false });
  const anahtar = kaynak ? ('belge' in kaynak ? kaynak.belge.id : kaynak.dosya) : null;
  const sabit = useMemo(() => kaynak, [anahtar]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!sabit) return;
    let iptal = false;
    let u: string | null = null;
    (async () => {
      const blob = 'belge' in sabit ? await belgeDosyasiOku(sabit.belge).catch(() => undefined) : sabit.dosya;
      if (iptal) return;
      if (!blob) return setDurum({ url: null, yok: true });
      u = URL.createObjectURL(blob);
      setDurum({ url: u, yok: false });
    })();
    return () => {
      iptal = true;
      if (u) URL.revokeObjectURL(u);
      setDurum({ url: null, yok: false });
    };
  }, [sabit]);
  return durum;
}
