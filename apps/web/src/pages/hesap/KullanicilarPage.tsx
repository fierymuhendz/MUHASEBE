import { Yukleniyor } from '@/components/Yukleniyor';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AyarlaraDon } from '@/pages/ayarlar/AyarlaraDon';
import {
  FIRMALAR,
  KULLANICI_ROL_ETIKET,
  SIFRE_MIN_UZUNLUK,
  kullaniciAdiGecerli,
  kullaniciAdiGoster,
  kullaniciAdiNormal,
  type FirmaKimlik,
  type Kullanici,
  type KullaniciRol,
} from '@muhasebe/shared';
import { PageHeader } from '@/components/PageHeader';
import { Button, Field, formatTarih, inputClass } from '@/components/form';
import { CheckIcon, EyeIcon, PlusIcon, TrashIcon } from '@/components/icons';
import { useAuth } from '@/auth/AuthContext';
import { authArka } from '@/lib/authArka';

const BOS = { eposta: '', adSoyad: '', sifre: '', rol: 'kullanici' as KullaniciRol, firmalar: [] as FirmaKimlik[], saltOkunur: [] as FirmaKimlik[] };

/**
 * Firma yetkisi seçimi: her firma bir düğme; tıklandıkça yetkisiz → tam yetki (onay simgesi) → salt okunur (göz simgesi) → yetkisiz.
 * Yönetici rolü tüm firmalara tam yetkiyle girer.
 */
function FirmaSecimi({
  secili,
  saltOkunur,
  degisti,
  kilitli,
}: {
  secili: FirmaKimlik[];
  saltOkunur: FirmaKimlik[];
  degisti?: (yeni: FirmaKimlik[], saltOkunur: FirmaKimlik[]) => void;
  kilitli?: boolean;
}) {
  return (
    <div>
    <div className="flex flex-wrap gap-1.5">
      {FIRMALAR.map((f) => {
        const acik = secili.includes(f.id);
        const okur = acik && saltOkunur.includes(f.id);
        const sonraki = () => {
          if (!acik) return degisti?.([...secili, f.id], saltOkunur.filter((x) => x !== f.id));
          if (!okur) return degisti?.(secili, [...saltOkunur, f.id]);
          return degisti?.(secili.filter((x) => x !== f.id), saltOkunur.filter((x) => x !== f.id));
        };
        return (
          <button
            key={f.id}
            type="button"
            disabled={kilitli || !degisti}
            aria-pressed={acik}
            aria-label={!acik ? `${f.ad}: yetki yok (dokunun: tam yetki)` : okur ? `${f.ad}: salt okunur (dokunun: yetkiyi kaldır)` : `${f.ad}: tam yetki (dokunun: salt okunur)`}
            onClick={sonraki}
            className={`rounded-full border px-2.5 py-1 text-xs font-medium transition disabled:cursor-default ${
              okur
                ? 'border-amber-300 bg-amber-50 text-amber-700'
                : acik
                  ? 'border-brand-300 bg-brand-50 text-brand-700'
                  : 'border-slate-200 bg-white text-slate-400 hover:text-slate-600'
            } ${kilitli ? 'opacity-60' : ''}`}
          >
            {okur ? <EyeIcon className="mr-1 inline size-3.5 align-[-2px]" /> : acik ? <CheckIcon className="mr-1 inline size-3.5 align-[-2px]" /> : null}
            {f.kisaAd}
            {okur ? ' (salt okunur)' : ''}
          </button>
        );
      })}
    </div>
      {/* Telefonda fareyle üstüne gelinemez: döngü görünür yazılır. */}
      {degisti && !kilitli && <p className="mt-1.5 text-xs text-slate-400">Firmaya dokundukça: yetkisiz → tam yetki → salt okunur → yetkisiz</p>}
    </div>
  );
}

/** Yönetici: kullanıcı listesi, kullanıcı ekleme ve silme. Kayıt ekranı yok; hesapları yalnızca yönetici açar. */
export function KullanicilarPage() {
  const { kullanici: ben, demo } = useAuth();
  const [liste, setListe] = useState<Kullanici[] | null>(null);
  const [form, setForm] = useState(BOS);
  const [formAcik, setFormAcik] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const [bilgi, setBilgi] = useState<string | null>(null);
  const [silinecek, setSilinecek] = useState<string | null>(null);
  const [gonderiliyor, setGonderiliyor] = useState(false);

  const yukle = useCallback(() => {
    authArka
      .kullanicilar()
      .then(setListe)
      .catch((e: Error) => setHata(e.message));
  }, []);
  useEffect(yukle, [yukle]);

  const firmaYetkisiVar = !!authArka.firmaYetkisiKaydet;
  const gecerli =
    kullaniciAdiGecerli(form.eposta) && form.adSoyad.trim().length >= 2 && form.sifre.length >= SIFRE_MIN_UZUNLUK;

  async function ekle(e: FormEvent) {
    e.preventDefault();
    if (!gecerli) return;
    setHata(null);
    setBilgi(null);
    setGonderiliyor(true);
    try {
      const yeni = await authArka.kullaniciEkle(form);
      setBilgi(`${yeni.adSoyad} eklendi. Geçici şifreyi kendisine iletin; ilk girişte değiştirmesi istenecek.`);
      setForm(BOS);
      setFormAcik(false);
      yukle();
    } catch (err) {
      setHata(err instanceof Error ? err.message : 'Kullanıcı eklenemedi');
    } finally {
      setGonderiliyor(false);
    }
  }

  async function onayla(id: string) {
    setHata(null);
    setBilgi(null);
    try {
      await authArka.kullaniciOnayla?.(id);
      yukle();
    } catch (err) {
      setHata(err instanceof Error ? err.message : 'Kullanıcı onaylanamadı');
    }
  }

  async function firmaYetkisi(k: Kullanici, firmalar: FirmaKimlik[], saltOkunur: FirmaKimlik[]) {
    setHata(null);
    setBilgi(null);
    // Ekranda hemen göster; kayıt başarısız olursa liste yeniden yüklenir.
    setListe((l) => l?.map((x) => (x.id === k.id ? { ...x, firmalar, saltOkunur } : x)) ?? l);
    try {
      await authArka.firmaYetkisiKaydet?.(k.id, firmalar, saltOkunur);
    } catch (err) {
      setHata(err instanceof Error ? err.message : 'Firma yetkisi kaydedilemedi');
      yukle();
    }
  }

  async function sil(id: string) {
    setHata(null);
    setBilgi(null);
    try {
      await authArka.kullaniciSil(id);
      setSilinecek(null);
      yukle();
    } catch (err) {
      setHata(err instanceof Error ? err.message : 'Kullanıcı silinemedi');
    }
  }

  return (
    <div className="mx-auto max-w-4xl">
      <AyarlaraDon />
      <PageHeader
        title="Kullanıcılar"
        description={`Sisteme giriş yapabilecek kişiler ve girebilecekleri firmalar. Yöneticiler tüm firmalara girer; kullanıcılar yalnızca işaretli firmaları görür; göz simgeli (salt okunur) firmada yalnızca görüntüleyebilir, değişiklik yapamaz.${demo ? ' (Demo: bu tarayıcıda saklanır)' : ''}`}
        actions={
          !formAcik && (
            <Button onClick={() => setFormAcik(true)}>
              <PlusIcon className="size-4" /> Kullanıcı ekle
            </Button>
          )
        }
      />

      {hata && (
        <p role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
          {hata}
        </p>
      )}
      {bilgi && (
        <p role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700">
          {bilgi}
        </p>
      )}

      {formAcik && (
        <form onSubmit={ekle} className="mb-6 rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">Yeni kullanıcı</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Ad soyad" required>
              {(id) => (
                <input id={id} className={inputClass} value={form.adSoyad} onChange={(e) => setForm({ ...form, adSoyad: e.target.value })} />
              )}
            </Field>
            <Field
              label="Kullanıcı adı"
              required
              hint={
                form.eposta && !kullaniciAdiGecerli(form.eposta)
                  ? '3-30 karakter; boşluk olmadan harf, rakam, nokta, tire'
                  : form.eposta && kullaniciAdiNormal(form.eposta) !== form.eposta
                    ? `Giriş adı: ${kullaniciAdiNormal(form.eposta)}`
                    : 'Giriş bu adla yapılır; e-posta gerekmez'
              }
            >
              {(id) => (
                <input
                  id={id}
                  type="text"
                  autoComplete="off"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="ör. ahmet"
                  className={inputClass}
                  value={form.eposta}
                  onChange={(e) => setForm({ ...form, eposta: e.target.value })}
                />
              )}
            </Field>
            <Field label="Geçici şifre" required hint={`En az ${SIFRE_MIN_UZUNLUK} karakter; kullanıcı ilk girişte değiştirir`}>
              {(id) => (
                <input
                  id={id}
                  type="text"
                  autoComplete="off"
                  className={inputClass}
                  value={form.sifre}
                  onChange={(e) => setForm({ ...form, sifre: e.target.value })}
                />
              )}
            </Field>
            <Field label="Rol" required>
              {(id) => (
                <select
                  id={id}
                  className={inputClass}
                  value={form.rol}
                  onChange={(e) => setForm({ ...form, rol: e.target.value as KullaniciRol })}
                >
                  <option value="kullanici">{KULLANICI_ROL_ETIKET.kullanici}</option>
                  <option value="admin">{KULLANICI_ROL_ETIKET.admin}</option>
                </select>
              )}
            </Field>
          </div>
          {firmaYetkisiVar && (
            <div className="mt-4">
              <p className="mb-1.5 text-sm font-medium text-slate-700">Girebileceği firmalar</p>
              {form.rol === 'admin' ? (
                <p className="text-xs text-slate-500">Yönetici tüm firmalara girer.</p>
              ) : (
                <>
                  <FirmaSecimi secili={form.firmalar} saltOkunur={form.saltOkunur} degisti={(firmalar, saltOkunur) => setForm({ ...form, firmalar, saltOkunur })} />
                  {!form.firmalar.length && <p className="mt-1.5 text-xs text-amber-600">Firma seçilmezse kullanıcı hiçbir firmanın verisini göremez.</p>}
                </>
              )}
            </div>
          )}
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => (setFormAcik(false), setForm(BOS))}>
              Vazgeç
            </Button>
            <Button type="submit" disabled={!gecerli || gonderiliyor}>
              {gonderiliyor ? 'Ekleniyor…' : 'Ekle'}
            </Button>
          </div>
        </form>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {liste === null ? (
          <Yukleniyor />
        ) : (
          <ul className="divide-y divide-slate-100">
            {liste.map((k) => (
              <li key={k.id} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-900">
                    {k.adSoyad}
                    {k.id === ben?.id && <span className="ml-2 text-xs font-normal text-slate-400">(siz)</span>}
                  </p>
                  <p className="truncate text-xs text-slate-500">{kullaniciAdiGoster(k.eposta)}</p>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                    k.rol === 'admin' ? 'bg-brand-50 text-brand-700' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {KULLANICI_ROL_ETIKET[k.rol]}
                </span>
                {k.onayBekliyor && (
                  <span className="flex items-center gap-1">
                    <span className="rounded-full bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-700">Onay bekliyor</span>
                    <Button className="px-3 py-1.5" onClick={() => onayla(k.id)}>
                      Onayla
                    </Button>
                  </span>
                )}
                {k.sifreDegistirilmeli && (
                  <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">Geçici şifre</span>
                )}
                <span className="hidden text-xs text-slate-400 sm:inline">{formatTarih(k.olusturma.slice(0, 10))}</span>
                {firmaYetkisiVar && (
                  <div className="order-last basis-full">
                    {k.rol === 'admin' ? (
                      <p className="text-xs text-slate-400">Tüm firmalar (yönetici)</p>
                    ) : (
                      <FirmaSecimi secili={k.firmalar ?? []} saltOkunur={k.saltOkunur ?? []} degisti={(f, o) => void firmaYetkisi(k, f, o)} />
                    )}
                  </div>
                )}
                {k.id !== ben?.id &&
                  (silinecek === k.id ? (
                    <span className="flex gap-1">
                      <Button variant="danger" className="px-3 py-1.5" onClick={() => sil(k.id)}>
                        Sil
                      </Button>
                      <Button variant="ghost" className="px-3 py-1.5" onClick={() => setSilinecek(null)}>
                        Vazgeç
                      </Button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSilinecek(k.id)}
                      className="rounded-xl p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      aria-label={`${k.adSoyad} kullanıcısını sil`}
                    >
                      <TrashIcon className="size-4" />
                    </button>
                  ))}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
