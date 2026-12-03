import { useState, type FormEvent } from 'react';
import { AyarlaraDon } from '@/pages/ayarlar/AyarlaraDon';
import { KULLANICI_ROL_ETIKET, SIFRE_MIN_UZUNLUK, kullaniciAdiGoster } from '@muhasebe/shared';
import { PageHeader } from '@/components/PageHeader';
import { Button, Field, formatTarih, inputClass } from '@/components/form';
import { useAuth } from '@/auth/AuthContext';
import { BulutAktarmaKarti } from '@/components/bulut/BulutParcalari';

/** Hesabım: profil bilgileri ve şifre değiştirme. */
export function HesapPage() {
  const { kullanici, sifreDegistir, demo } = useAuth();
  const [mevcut, setMevcut] = useState('');
  const [yeni, setYeni] = useState('');
  const [tekrar, setTekrar] = useState('');
  const [hata, setHata] = useState<string | null>(null);
  const [basari, setBasari] = useState(false);
  const [gonderiliyor, setGonderiliyor] = useState(false);

  if (!kullanici) return null;

  const yeniHata =
    yeni && yeni.length < SIFRE_MIN_UZUNLUK ? `En az ${SIFRE_MIN_UZUNLUK} karakter olmalı` : false;
  const tekrarHata = tekrar && tekrar !== yeni ? 'Şifreler eşleşmiyor' : false;
  const gecerli = mevcut && yeni.length >= SIFRE_MIN_UZUNLUK && yeni === tekrar;

  async function gonder(e: FormEvent) {
    e.preventDefault();
    if (!gecerli) return;
    setHata(null);
    setBasari(false);
    setGonderiliyor(true);
    try {
      await sifreDegistir({ mevcutSifre: mevcut, yeniSifre: yeni });
      setMevcut('');
      setYeni('');
      setTekrar('');
      setBasari(true);
    } catch (err) {
      setHata(err instanceof Error ? err.message : 'Şifre değiştirilemedi');
    } finally {
      setGonderiliyor(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <AyarlaraDon />
      <PageHeader title="Hesabım" description="Profil bilgileriniz ve şifre değiştirme" />

      <div className="grid gap-6 lg:grid-cols-5">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-2">
          <h2 className="text-sm font-semibold text-slate-900">Profil</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div>
              <dt className="text-xs text-slate-500">Ad soyad</dt>
              <dd className="font-medium text-slate-900">{kullanici.adSoyad}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Kullanıcı adı</dt>
              <dd className="font-medium break-all text-slate-900">{kullaniciAdiGoster(kullanici.eposta)}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Rol</dt>
              <dd className="font-medium text-slate-900">{KULLANICI_ROL_ETIKET[kullanici.rol]}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Oluşturulma</dt>
              <dd className="font-medium text-slate-900">{formatTarih(kullanici.olusturma.slice(0, 10))}</dd>
            </div>
          </dl>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-3">
          <h2 className="text-sm font-semibold text-slate-900">Şifre değiştir</h2>
          <p className="mt-1 text-xs text-slate-500">
            Şifre değişince diğer cihazlardaki oturumlarınız kapanır.
            {demo && ' Demo modunda yeni şifre yalnızca bu tarayıcıda geçerlidir.'}
          </p>
          <form onSubmit={gonder} className="mt-4 space-y-4">
            <Field label="Mevcut şifre" required>
              {(id) => (
                <input
                  id={id}
                  type="password"
                  autoComplete="current-password"
                  className={inputClass}
                  value={mevcut}
                  onChange={(e) => setMevcut(e.target.value)}
                />
              )}
            </Field>
            <Field label="Yeni şifre" required error={yeniHata} hint={`En az ${SIFRE_MIN_UZUNLUK} karakter`}>
              {(id) => (
                <input
                  id={id}
                  type="password"
                  autoComplete="new-password"
                  className={inputClass}
                  value={yeni}
                  onChange={(e) => setYeni(e.target.value)}
                />
              )}
            </Field>
            <Field label="Yeni şifre (tekrar)" required error={tekrarHata}>
              {(id) => (
                <input
                  id={id}
                  type="password"
                  autoComplete="new-password"
                  className={inputClass}
                  value={tekrar}
                  onChange={(e) => setTekrar(e.target.value)}
                />
              )}
            </Field>

            {hata && (
              <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {hata}
              </p>
            )}
            {basari && (
              <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                Şifreniz değiştirildi.
              </p>
            )}

            <div className="flex justify-end">
              <Button type="submit" disabled={!gecerli || gonderiliyor}>
                {gonderiliyor ? 'Kaydediliyor…' : 'Şifreyi değiştir'}
              </Button>
            </div>
          </form>
        </section>
        <BulutAktarmaKarti />
      </div>
    </div>
  );
}
