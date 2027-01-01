-- ============================================================================
-- Muhasebe: Supabase kurulumu (bulut veritabanı, giriş ve belge deposu)
--
-- Supabase panelinde: SQL Editor → New query → bu dosyanın tamamını yapıştır → Run.
-- Tekrar çalıştırmak güvenlidir: var olan tablo ve veriler silinmez.
--
-- Güvenlik modeli:
--  * Herkes kayıt olabilse bile, yönetici ONAYLAMADIĞI kullanıcı hiçbir veriyi göremez/yazamaz.
--  * İlk kayıtlı kullanıcı otomatik olarak onaylı yöneticidir.
--  * Veriler kayıt başına satır olarak tablolarda tutulur (cari_kartlari, cari_hareketleri, kasa_hareketleri ...).
--    Uygulama tablolara doğrudan yazamaz: her değişiklik `donem_yaz` fonksiyonundan geçer; sunucu yetkiyi,
--    revizyonu (iki cihaz birbirinin değişikliğini ezmez), tutar/tarih kurallarını ve
--    yönetici işlemlerini denetler (kasa/banka eksi bakiyeye düşebilir). Eski düzendeki yıl başına tek blok (`donemler`) ilk açılışta tablolara
--    taşınır ve yedek olarak kalır.
--  * Firmalar tamamen ayrıdır: her veri satırı ve belge dosyası bir firmaya aittir; kullanıcı yalnızca
--    yetkili olduğu firmaları görür (yönetici hepsini). Firmalardan önceki veriler Mahmutoğulları Merkez'dedir.
-- ============================================================================

-- ---------------------------------------------------------------- Kullanıcılar
create table if not exists public.uyeler (
  user_id uuid primary key references auth.users (id) on delete cascade,
  eposta text not null,
  ad_soyad text not null default '',
  rol text not null default 'kullanici' check (rol in ('admin', 'kullanici')),
  onayli boolean not null default false,
  sifre_degistirilmeli boolean not null default false,
  olusturma timestamptz not null default now()
);
alter table public.uyeler enable row level security;

-- Onaylı üye mi? (RLS içinde özyinelemeyi önlemek için security definer)
create or replace function public.onayli_uye() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.uyeler where user_id = auth.uid() and onayli);
$$;

create or replace function public.yonetici_mi() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.uyeler where user_id = auth.uid() and onayli and rol = 'admin');
$$;

-- Davetler: Supabase'te kayıt (signUp) herkese açık anahtarla çağrılabildiği için yeni hesap ancak yöneticinin
-- az önce oluşturduğu tek kullanımlık bir davet koduyla açılabilir (Kullanıcılar → Kullanıcı ekle bunu kendisi yapar).
-- Davetsiz kayıt denemesi veritabanında reddedilir; hiçbir hesap oluşmaz.
create table if not exists public.davetler (
  kod text primary key,
  olusturan uuid not null default auth.uid(),
  olusturma timestamptz not null default now(),
  kullanildi timestamptz
);
alter table public.davetler enable row level security;

-- Yeni auth kullanıcısı → üye kaydı (ilk kullanıcı yönetici ve onaylı, diğerleri geçerli davet ister)
create or replace function public.yeni_uye() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  ilk boolean;
  davet text;
begin
  select not exists (select 1 from public.uyeler) into ilk;
  if not ilk then
    davet := new.raw_user_meta_data ->> 'davet';
    update public.davetler set kullanildi = now()
      where kod = davet and kullanildi is null and olusturma > now() - interval '1 hour';
    if davet is null or not found then
      raise exception 'Kayıt kapalı: yeni kullanıcıyı yalnızca yönetici ekleyebilir.';
    end if;
  end if;
  insert into public.uyeler (user_id, eposta, ad_soyad, rol, onayli)
  values (
    new.id,
    lower(coalesce(new.email, '')),
    coalesce(new.raw_user_meta_data ->> 'ad_soyad', split_part(coalesce(new.email, ''), '@', 1)),
    case when ilk then 'admin' else 'kullanici' end,
    ilk
  )
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop policy if exists davetler_ekle on public.davetler;
create policy davetler_ekle on public.davetler for insert to authenticated with check (public.yonetici_mi());
drop policy if exists davetler_oku on public.davetler;
create policy davetler_oku on public.davetler for select to authenticated using (public.yonetici_mi());

drop trigger if exists yeni_uye_tetik on auth.users;
create trigger yeni_uye_tetik after insert on auth.users
  for each row execute function public.yeni_uye();

-- Bu betikten ÖNCE panelden açılmış kullanıcılar da üye olsun (ilk açılan yönetici olur)
insert into public.uyeler (user_id, eposta, ad_soyad, rol, onayli)
select u.id, lower(coalesce(u.email, '')), split_part(coalesce(u.email, ''), '@', 1),
       case when row_number() over (order by u.created_at) = 1 and not exists (select 1 from public.uyeler) then 'admin' else 'kullanici' end,
       row_number() over (order by u.created_at) = 1 and not exists (select 1 from public.uyeler)
from auth.users u
on conflict (user_id) do nothing;

drop policy if exists uyeler_oku on public.uyeler;
create policy uyeler_oku on public.uyeler for select to authenticated
  using (user_id = auth.uid() or public.yonetici_mi());
drop policy if exists uyeler_yonet on public.uyeler;
create policy uyeler_yonet on public.uyeler for update to authenticated
  using (public.yonetici_mi()) with check (public.yonetici_mi());
drop policy if exists uyeler_sil on public.uyeler;
create policy uyeler_sil on public.uyeler for delete to authenticated
  using (public.yonetici_mi() and user_id <> auth.uid());

-- Kullanıcı kendi şifresini değiştirince "geçici şifre" uyarısını kapatır
create or replace function public.sifre_degistirildi() returns void
language sql security definer set search_path = public as $$
  update public.uyeler set sifre_degistirilmeli = false where user_id = auth.uid();
$$;

-- Eskiden giriş ekranı kullanıcı adından e-postayı bulan `giris_epostasi` fonksiyonunu oturum açmadan çağırırdı;
-- bu, kullanıcı adı tahmin edilerek gerçek e-posta adreslerinin toplanmasına izin veriyordu. Kaldırıldı:
-- gerçek e-postayla açılmış hesaplar girişte e-postanın tamamını yazar.
drop function if exists public.giris_epostasi(text);

-- E-posta doğrulaması kullanılmıyor: doğrulama bekleyen hesaplar doğrulanmış sayılır
-- (veri görmek için yine yönetici onayı gerekir).
update auth.users set email_confirmed_at = now() where email_confirmed_at is null;

-- ---------------------------------------------------------------- Firmalar (şirketler)
-- Her firmanın verisi tamamen ayrıdır: veri satırları `firma_id` taşır ve RLS kuralları kullanıcının yalnızca
-- yetkili olduğu firmaların satırlarını görmesine/yazmasına izin verir (uygulama hatası olsa bile veritabanı
-- başka firmanın verisini vermez). Yönetici tüm firmalara girer ve kullanıcı yetkilerini belirler.
create table if not exists public.firmalar (
  id text primary key,
  ad text not null,
  sira integer not null default 0
);
alter table public.firmalar enable row level security;
insert into public.firmalar (id, ad, sira) values
  ('merkez', 'Mahmutoğulları Merkez', 1),
  ('ulas', 'Mahmutoğulları Ulaş', 2),
  ('bedirli', 'Mahmutoğulları Bedirli', 3),
  ('yeniyapan', 'Mahmutoğulları Yeniyapan', 4)
on conflict (id) do update set ad = excluded.ad, sira = excluded.sira;

-- Kullanıcı → girebileceği firmalar (yöneticiler için kayıt gerekmez, hepsine girer)
create table if not exists public.firma_yetkileri (
  user_id uuid not null references public.uyeler (user_id) on delete cascade,
  firma_id text not null references public.firmalar (id) on delete cascade,
  primary key (user_id, firma_id)
);
alter table public.firma_yetkileri enable row level security;

-- Oturumdaki kullanıcı bu firmaya girebilir mi? (onaylı yönetici ya da yetkisi olan onaylı kullanıcı)
create or replace function public.firma_erisimi(f text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.uyeler u
    where u.user_id = auth.uid() and u.onayli
      and (u.rol = 'admin' or exists (select 1 from public.firma_yetkileri y where y.user_id = u.user_id and y.firma_id = f))
  );
$$;

-- Salt okunur yetki: `yazma = false` olan kullanıcı firmanın verisini görür ama değiştiremez (belge de yükleyemez).
alter table public.firma_yetkileri add column if not exists yazma boolean not null default true;

-- Oturumdaki kullanıcı bu firmanın verisini değiştirebilir mi? (yönetici ya da yazma yetkili kullanıcı)
create or replace function public.firma_yazma(f text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.uyeler u
    where u.user_id = auth.uid() and u.onayli
      and (u.rol = 'admin' or exists (select 1 from public.firma_yetkileri y where y.user_id = u.user_id and y.firma_id = f and y.yazma))
  );
$$;

drop policy if exists firmalar_oku on public.firmalar;
create policy firmalar_oku on public.firmalar for select to authenticated using (public.firma_erisimi(id));

drop policy if exists firma_yetkileri_oku on public.firma_yetkileri;
create policy firma_yetkileri_oku on public.firma_yetkileri for select to authenticated
  using (user_id = auth.uid() or public.yonetici_mi());
drop policy if exists firma_yetkileri_ekle on public.firma_yetkileri;
create policy firma_yetkileri_ekle on public.firma_yetkileri for insert to authenticated with check (public.yonetici_mi());
drop policy if exists firma_yetkileri_sil on public.firma_yetkileri;
create policy firma_yetkileri_sil on public.firma_yetkileri for delete to authenticated using (public.yonetici_mi());
drop policy if exists firma_yetkileri_guncelle on public.firma_yetkileri;
create policy firma_yetkileri_guncelle on public.firma_yetkileri for update to authenticated
  using (public.yonetici_mi()) with check (public.yonetici_mi());

-- ---------------------------------------------------------------- Veriler (çalışma yılları)
create table if not exists public.donemler (
  yil integer primary key,
  veri jsonb not null,
  surum integer not null,
  revizyon bigint not null default 1,
  guncelleme timestamptz not null default now(),
  guncelleyen uuid default auth.uid()
);
alter table public.donemler enable row level security;

-- Firma ayrımı (bir kez çalışır): satırlara `firma_id` eklenir. Firmalardan ÖNCE girilmiş tüm veriler
-- Mahmutoğulları Merkez'e aittir; hiçbir satır silinmez. Birincil anahtar (firma, yıl) olur: her firmanın
-- her yılı ayrı satırdır. O ana kadar veriyi gören onaylı kullanıcılara Merkez yetkisi verilir (erişimleri
-- kesilmesin); diğer firmalara yetkiyi yönetici Kullanıcılar sayfasından verir.
do $$
declare
  pk text;
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'donemler' and column_name = 'firma_id'
  ) then
    alter table public.donemler add column firma_id text not null default 'merkez' references public.firmalar (id);
    select conname into pk from pg_constraint where conrelid = 'public.donemler'::regclass and contype = 'p';
    if pk is not null then
      execute format('alter table public.donemler drop constraint %I', pk);
    end if;
    alter table public.donemler add primary key (firma_id, yil);
    alter table public.donemler alter column firma_id drop default;
    insert into public.firma_yetkileri (user_id, firma_id)
      select user_id, 'merkez' from public.uyeler where onayli and rol <> 'admin'
      on conflict do nothing;
  end if;
end $$;

drop policy if exists donemler_oku on public.donemler;
create policy donemler_oku on public.donemler for select to authenticated using (public.firma_erisimi(firma_id));
drop policy if exists donemler_ekle on public.donemler;
create policy donemler_ekle on public.donemler for insert to authenticated with check (public.firma_yazma(firma_id));
drop policy if exists donemler_guncelle on public.donemler;
create policy donemler_guncelle on public.donemler for update to authenticated
  using (public.firma_yazma(firma_id)) with check (public.firma_yazma(firma_id));
-- Silme politikası yok: çalışma yılı verisi uygulamadan silinemez.

-- Uygulamanın firma ayrımından önceki sürümü (veri sürümü < 5) firma bilmeden yazar; açık kalmış eski bir
-- sekmenin başka firmanın satırını ezmemesi için bu yazışlar reddedilir (sayfa yenilenince yeni sürüm yazar).
-- Satırın firması sonradan değiştirilemez.
create or replace function public.donem_yazis_kontrol() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  ham bytea;
begin
  -- Verisi kayıt tablolarına taşınan (ya da taşınmakta olan) firmanın eski blok satırı artık yazılamaz (yedek kalır).
  if exists (select 1 from public.firma_tasima t where t.firma_id = new.firma_id) then
    raise exception 'Bu firmanın verisi yeni yapıya taşındı. Kaydetmek için sayfayı yenileyin.';
  end if;
  if new.surum < 5 then
    raise exception 'Uygulamanın eski bir sürümü açık. Kaydetmek için sayfayı yenileyin.';
  end if;
  if tg_op = 'UPDATE' and new.firma_id is distinct from old.firma_id then
    raise exception 'Kaydın firması değiştirilemez.';
  end if;
  -- Veri ya düz bir depo nesnesi ya da uygulamanın gzip+base64 paketi olmalı; bozuk veri firmayı herkes için
  -- açılmaz hale getireceği için reddedilir.
  if jsonb_typeof(new.veri) <> 'object' then
    raise exception 'Geçersiz veri biçimi.';
  end if;
  if new.veri ? 'sikistirma' then
    if new.veri ->> 'sikistirma' <> 'gzip-base64' or jsonb_typeof(new.veri -> 'veri') <> 'string' then
      raise exception 'Geçersiz veri biçimi.';
    end if;
    begin
      ham := decode(new.veri ->> 'veri', 'base64');
    exception when others then
      raise exception 'Geçersiz veri biçimi (base64 çözülemedi).';
    end;
    if length(ham) < 18 or substring(ham from 1 for 2) <> '\x1f8b'::bytea then
      raise exception 'Geçersiz veri biçimi (gzip değil).';
    end if;
  end if;
  -- Toplu silme engeli: yılın verisinin yarısından fazlasını tek yazışta silmek (ör. siteyi sıfırlamak ya da
  -- veriyi boşaltmak) yalnızca yöneticiye açıktır. Uygulamada sıradan işlemler veriyi bu kadar küçültmez.
  if tg_op = 'UPDATE' and not public.yonetici_mi()
     and octet_length(old.veri::text) > 20000
     and octet_length(new.veri::text) * 2 < octet_length(old.veri::text) then
    raise exception 'Bu kayıt yılın verisinin yarısından fazlasını siliyor; bunu yalnızca yönetici yapabilir.';
  end if;
  return new;
end;
$$;
drop trigger if exists donem_yazis_kontrol_tetik on public.donemler;
create trigger donem_yazis_kontrol_tetik before insert or update on public.donemler
  for each row execute function public.donem_yazis_kontrol();

-- Her değişiklikten önceki hali saklanır (yanlışlıkla ezilen veri geri alınabilsin)
create table if not exists public.donem_gecmisi (
  id bigint generated always as identity primary key,
  firma_id text not null default 'merkez',
  yil integer not null,
  revizyon bigint not null,
  veri jsonb not null,
  surum integer not null,
  kaydedilme timestamptz not null default now(),
  guncelleyen uuid
);
-- Firma ayrımından önceki geçmiş kayıtları Merkez'e aittir.
alter table public.donem_gecmisi add column if not exists firma_id text not null default 'merkez';
alter table public.donem_gecmisi enable row level security;
drop policy if exists gecmis_oku on public.donem_gecmisi;
create policy gecmis_oku on public.donem_gecmisi for select to authenticated using (public.yonetici_mi());

-- Saklama: son 2 günde en fazla saatte bir, son 60 günde günde bir, daha eskiler ayda bir kopya kalır
-- (her yazışta yılın tamamı ~MB'larca olduğundan sınırsız saklamak veritabanını doldurur).
create or replace function public.donem_gecmisi_seyrelt(f text, y integer) returns void
language sql security definer set search_path = public as $$
  delete from public.donem_gecmisi g
  where g.firma_id = f and g.yil = y and g.kaydedilme < now() - interval '2 days'
    and g.id not in (
      select distinct on (date_trunc(case when k.kaydedilme < now() - interval '60 days' then 'month' else 'day' end, k.kaydedilme)) k.id
      from public.donem_gecmisi k
      where k.firma_id = f and k.yil = y and k.kaydedilme < now() - interval '2 days'
      order by date_trunc(case when k.kaydedilme < now() - interval '60 days' then 'month' else 'day' end, k.kaydedilme), k.kaydedilme desc
    );
$$;

create or replace function public.donem_gecmise_yaz() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- Her yazışı değil, en fazla saatte bir önceki hali saklar (yer kaplamasın).
  if not exists (
    select 1 from public.donem_gecmisi
    where firma_id = old.firma_id and yil = old.yil and kaydedilme > now() - interval '1 hour'
  ) then
    insert into public.donem_gecmisi (firma_id, yil, revizyon, veri, surum, guncelleyen)
    values (old.firma_id, old.yil, old.revizyon, old.veri, old.surum, old.guncelleyen);
    perform public.donem_gecmisi_seyrelt(old.firma_id, old.yil);
  end if;
  new.guncelleme := now();
  new.guncelleyen := auth.uid();
  return new;
end;
$$;
drop trigger if exists donem_gecmis_tetik on public.donemler;
create trigger donem_gecmis_tetik before update on public.donemler
  for each row execute function public.donem_gecmise_yaz();

-- Yeni satırda da kim/ne zaman sunucuda yazılır (istemcinin gönderdiği değer dikkate alınmaz).
create or replace function public.donem_ekleyen() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.guncelleme := now();
  new.guncelleyen := auth.uid();
  return new;
end;
$$;
drop trigger if exists donem_ekleyen_tetik on public.donemler;
create trigger donem_ekleyen_tetik before insert on public.donemler
  for each row execute function public.donem_ekleyen();

-- İşlem günlüğü: her yazış (kim, ne zaman, hangi firma/yıl, veri boyutu) sunucu tarafından yazılır. Kullanıcılar
-- bu tabloya yazamaz ve silemez; yalnızca yönetici okur. Uygulamadaki "Son silinenler" bilgisinden bağımsız,
-- sahtelenemez denetim izidir.
create table if not exists public.donem_gunlugu (
  id bigint generated always as identity primary key,
  firma_id text not null,
  yil integer not null,
  revizyon bigint not null,
  kullanici uuid,
  eposta text,
  zaman timestamptz not null default now(),
  islem text not null,
  boyut integer not null,
  onceki_boyut integer
);
alter table public.donem_gunlugu enable row level security;
drop policy if exists gunluk_oku on public.donem_gunlugu;
create policy gunluk_oku on public.donem_gunlugu for select to authenticated using (public.yonetici_mi());

create or replace function public.donem_gunluge_yaz() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.donem_gunlugu (firma_id, yil, revizyon, kullanici, eposta, islem, boyut, onceki_boyut)
  values (
    new.firma_id, new.yil, new.revizyon, auth.uid(),
    (select eposta from public.uyeler where user_id = auth.uid()),
    lower(tg_op), octet_length(new.veri::text),
    case when tg_op = 'UPDATE' then octet_length(old.veri::text) end
  );
  return null;
end;
$$;
drop trigger if exists donem_gunluk_tetik on public.donemler;
create trigger donem_gunluk_tetik after insert or update on public.donemler
  for each row execute function public.donem_gunluge_yaz();

-- Firma ayrımından önceki satırlar yeni veri sürümüne (5) yükseltilir: veri biçimi aynıdır; revizyon artışı
-- açık kalmış eski sekmelerin değişikliği görüp "sayfayı yenileyin" demesini sağlar.
update public.donemler set surum = 5, revizyon = revizyon + 1 where surum < 5;

-- Anlık senkron (bir cihazdaki değişiklik diğerlerine hemen gelsin)
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'donemler'
  ) then
    alter publication supabase_realtime add table public.donemler;
  end if;
end $$;

-- ---------------------------------------------------------------- Kayıt tabloları (veri sürümü 6)
-- Çalışma yılının verisi tek blok yerine kayıt başına satır olarak tutulur (cari kartları, hareketler, faturalar,
-- çekler ...: her dizi ayrı tablo). İstemci tablolara doğrudan yazamaz; her değişiklik `donem_yaz` fonksiyonundan
-- geçer ve sunucu şunları denetler: firma yazma yetkisi, revizyon (iki cihaz birbirini ezmez), tutarların kuruş
-- cinsinden tam sayı olması, tarihlerin çalışma yılı içinde olması, yönetici işlemleri (Zirve aktarımı, siteyi sıfırlama) ve yönetici olmayanın toplu silmesi.
-- Değişen ya da silinen her kaydın önceki hali `kayit_gecmisi`ne yazılır; satırlar silinmez, `silindi` işaretlenir.
--
-- Geçiş: firmanın verisi ilk açılışta uygulama tarafından eski `donemler` bloğundan bu tablolara taşınır
-- (`tasima_baslat` → `donem_yaz(..., 'tasima', ...)` → `tasima_bitir`). Eski blok satırı yedek olarak kalır,
-- taşıma başladıktan sonra artık yazılamaz.

-- Firma verisinin taşınma durumu (satır yoksa firma henüz eski blok düzeninde).
create table if not exists public.firma_tasima (
  firma_id text primary key references public.firmalar (id),
  durum text not null check (durum in ('tasiniyor', 'tamam')),
  baslama timestamptz not null default now(),
  bitis timestamptz,
  tasiyan uuid
);
alter table public.firma_tasima enable row level security;
drop policy if exists firma_tasima_oku on public.firma_tasima;
create policy firma_tasima_oku on public.firma_tasima for select to authenticated using (public.firma_erisimi(firma_id));

-- Her firmanın her yılı için revizyon (her başarılı yazışta bir artar) ve en düşük uygulama sürümü.
create table if not exists public.donem_durumu (
  firma_id text not null references public.firmalar (id),
  yil integer not null check (yil between 2000 and 2100),
  revizyon bigint not null default 0,
  surum integer not null default 6,
  guncelleyen uuid,
  guncelleme timestamptz not null default now(),
  primary key (firma_id, yil)
);
alter table public.donem_durumu enable row level security;
drop policy if exists donem_durumu_oku on public.donem_durumu;
create policy donem_durumu_oku on public.donem_durumu for select to authenticated using (public.firma_erisimi(firma_id));

-- Depodaki diziler ve tabloları (sıra uygulamadaki `KAYIT_TABLOLARI` ile aynı).
create or replace function public.kayit_tablolari() returns text[]
language sql immutable as $$
  select array[
    'cari_kartlari', 'cari_hareketleri', 'cekler', 'kasalar', 'kasa_hareketleri', 'banka_hesaplari',
    'banka_hareketleri', 'stok_kartlari', 'stok_hareketleri', 'faturalar', 'silinenler', 'belge_kayitlari',
    'fatura_odemeleri', 'devreden_faturalar', 'devirler', 'cari_turleri', 'stok_rapor_fiyatlari'
  ];
$$;

do $$
declare
  t text;
begin
  foreach t in array public.kayit_tablolari() loop
    execute format($f$
      create table if not exists public.%1$I (
        firma_id text not null references public.firmalar (id),
        yil integer not null,
        id text not null,
        veri jsonb not null check (jsonb_typeof(veri) = 'object'),
        sira double precision not null,
        rev bigint not null,
        silindi boolean not null default false,
        guncelleyen uuid,
        guncelleme timestamptz not null default now(),
        primary key (firma_id, yil, id)
      )$f$, t);
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists oku on public.%I', t);
    execute format('create policy oku on public.%I for select to authenticated using (public.firma_erisimi(firma_id))', t);
    execute format('create index if not exists %I on public.%I (firma_id, yil, rev)', t || '_rev', t);
  end loop;
end $$;

-- Sorgulanabilir sütunlar (kaydın içinden sunucuda üretilir; istemci yazamaz).
alter table public.cari_kartlari add column if not exists kod text generated always as (veri ->> 'kod') stored;
alter table public.cari_kartlari add column if not exists ad text generated always as (veri ->> 'ad') stored;
alter table public.cari_kartlari add column if not exists tur text generated always as (veri ->> 'tur') stored;
alter table public.cari_hareketleri add column if not exists islem_id text generated always as (veri ->> 'islemId') stored;
alter table public.cari_hareketleri add column if not exists cari_id text generated always as (veri ->> 'cariId') stored;
alter table public.cari_hareketleri add column if not exists tarih text generated always as (veri ->> 'tarih') stored;
alter table public.cari_hareketleri add column if not exists borc numeric generated always as ((veri ->> 'borc')::numeric) stored;
alter table public.cari_hareketleri add column if not exists alacak numeric generated always as ((veri ->> 'alacak')::numeric) stored;
alter table public.cekler add column if not exists durum text generated always as (veri ->> 'durum') stored;
alter table public.cekler add column if not exists vade_tarihi text generated always as (veri ->> 'vadeTarihi') stored;
alter table public.cekler add column if not exists tutar numeric generated always as ((veri ->> 'tutar')::numeric) stored;
alter table public.kasalar add column if not exists kod text generated always as (veri ->> 'kod') stored;
alter table public.kasalar add column if not exists ad text generated always as (veri ->> 'ad') stored;
alter table public.kasa_hareketleri add column if not exists islem_id text generated always as (veri ->> 'islemId') stored;
alter table public.kasa_hareketleri add column if not exists kasa_id text generated always as (veri ->> 'kasaId') stored;
alter table public.kasa_hareketleri add column if not exists tarih text generated always as (veri ->> 'tarih') stored;
alter table public.kasa_hareketleri add column if not exists giris numeric generated always as ((veri ->> 'giris')::numeric) stored;
alter table public.kasa_hareketleri add column if not exists cikis numeric generated always as ((veri ->> 'cikis')::numeric) stored;
alter table public.banka_hesaplari add column if not exists kod text generated always as (veri ->> 'kod') stored;
alter table public.banka_hesaplari add column if not exists ad text generated always as (veri ->> 'ad') stored;
alter table public.banka_hareketleri add column if not exists islem_id text generated always as (veri ->> 'islemId') stored;
alter table public.banka_hareketleri add column if not exists banka_hesap_id text generated always as (veri ->> 'bankaHesapId') stored;
alter table public.banka_hareketleri add column if not exists tarih text generated always as (veri ->> 'tarih') stored;
alter table public.banka_hareketleri add column if not exists giris numeric generated always as ((veri ->> 'giris')::numeric) stored;
alter table public.banka_hareketleri add column if not exists cikis numeric generated always as ((veri ->> 'cikis')::numeric) stored;
alter table public.stok_kartlari add column if not exists kod text generated always as (veri ->> 'kod') stored;
alter table public.stok_kartlari add column if not exists ad text generated always as (veri ->> 'ad') stored;
alter table public.stok_hareketleri add column if not exists islem_id text generated always as (veri ->> 'islemId') stored;
alter table public.stok_hareketleri add column if not exists stok_id text generated always as (veri ->> 'stokId') stored;
alter table public.stok_hareketleri add column if not exists tarih text generated always as (veri ->> 'tarih') stored;
alter table public.stok_hareketleri add column if not exists miktar numeric generated always as ((veri ->> 'miktar')::numeric) stored;
alter table public.stok_hareketleri add column if not exists tutar numeric generated always as ((veri ->> 'tutar')::numeric) stored;
alter table public.faturalar add column if not exists islem_id text generated always as (veri ->> 'islemId') stored;
alter table public.faturalar add column if not exists cari_id text generated always as (veri ->> 'cariId') stored;
alter table public.faturalar add column if not exists tarih text generated always as (veri ->> 'tarih') stored;
alter table public.faturalar add column if not exists tur text generated always as (veri ->> 'tur') stored;
alter table public.devreden_faturalar add column if not exists cari_id text generated always as (veri ->> 'cariId') stored;
alter table public.devreden_faturalar add column if not exists tarih text generated always as (veri ->> 'tarih') stored;
alter table public.fatura_odemeleri add column if not exists fatura_id text generated always as (veri ->> 'faturaId') stored;
alter table public.fatura_odemeleri add column if not exists tarih text generated always as (veri ->> 'tarih') stored;
alter table public.fatura_odemeleri add column if not exists tutar numeric generated always as ((veri ->> 'tutar')::numeric) stored;
alter table public.belge_kayitlari add column if not exists islem_id text generated always as (veri ->> 'islemId') stored;
alter table public.silinenler add column if not exists tur text generated always as (veri ->> 'tur') stored;
create index if not exists cari_hareketleri_islem on public.cari_hareketleri (firma_id, yil, islem_id);
create index if not exists kasa_hareketleri_hesap on public.kasa_hareketleri (firma_id, yil, kasa_id);
create index if not exists banka_hareketleri_hesap on public.banka_hareketleri (firma_id, yil, banka_hesap_id);

-- Değişen/silinen kayıtların önceki hali (sunucu yazar; yalnızca yönetici okur).
create table if not exists public.kayit_gecmisi (
  id bigint generated always as identity primary key,
  firma_id text not null,
  yil integer not null,
  tablo text not null,
  kayit_id text not null,
  rev bigint not null,
  eski jsonb not null,
  silme boolean not null,
  kullanici uuid,
  zaman timestamptz not null default now()
);
create index if not exists kayit_gecmisi_kayit on public.kayit_gecmisi (firma_id, yil, tablo, kayit_id);
alter table public.kayit_gecmisi enable row level security;
drop policy if exists kayit_gecmisi_oku on public.kayit_gecmisi;
create policy kayit_gecmisi_oku on public.kayit_gecmisi for select to authenticated using (public.yonetici_mi());

-- İşlem günlüğüne kayıt sayıları (yönetici olmayanın saatlik silme sınırı buradan sayılır).
alter table public.donem_gunlugu add column if not exists degisen integer;
alter table public.donem_gunlugu add column if not exists silinen integer;
create index if not exists donem_gunlugu_kullanici on public.donem_gunlugu (kullanici, zaman);

-- Tek kaydın kuralları; uygunsa null, değilse kullanıcıya gösterilecek hata.
create or replace function public.kayit_hatasi(t text, y integer, v jsonb) returns text
language plpgsql immutable as $$
declare
  alan text;
  tarih text;
begin
  case t
    when 'devirler' then
      if jsonb_typeof(v -> 'kaynakYil') <> 'number' then return 'Devir kaydının yılı eksik.'; end if;
    when 'cari_turleri' then
      if coalesce(v ->> 'kod', '') = '' then return 'Cari türünün kodu eksik.'; end if;
    else
      if coalesce(v ->> 'id', '') = '' then return 'Kaydın kimliği eksik.'; end if;
  end case;
  -- Tutarlar kuruş cinsinden tam sayı; kasa/banka giriş ve çıkışı eksi olamaz.
  foreach alan in array case t
      when 'cari_hareketleri' then array['borc', 'alacak']
      when 'kasa_hareketleri' then array['giris', 'cikis']
      when 'banka_hareketleri' then array['giris', 'cikis']
      when 'cekler' then array['tutar']
      when 'fatura_odemeleri' then array['tutar']
      when 'stok_hareketleri' then array['tutar']
      when 'stok_rapor_fiyatlari' then array['birimFiyat']
      else array[]::text[] end
  loop
    if jsonb_typeof(v -> alan) is distinct from 'number' or (v ->> alan)::numeric <> trunc((v ->> alan)::numeric) then
      return format('Tutar (%s) kuruş cinsinden tam sayı olmalı.', alan);
    end if;
    if t in ('kasa_hareketleri', 'banka_hareketleri') and (v ->> alan)::numeric < 0 then
      return format('Tutar (%s) eksi olamaz.', alan);
    end if;
  end loop;
  -- İşlem tarihleri çalışma yılının içinde (çek ve fatura vadeleri hariç).
  if t in ('cari_hareketleri', 'kasa_hareketleri', 'banka_hareketleri', 'stok_hareketleri', 'faturalar', 'fatura_odemeleri') then
    tarih := v ->> 'tarih';
    if tarih is null or tarih !~ '^\d{4}-\d{2}-\d{2}$' then
      return 'Geçersiz tarih.';
    end if;
    if left(tarih, 4)::integer <> y then
      return format('%s tarihi %s çalışma yılının dışında.', to_char(tarih::date, 'DD.MM.YYYY'), y);
    end if;
  end if;
  if t in ('cari_hareketleri', 'kasa_hareketleri', 'banka_hareketleri', 'stok_hareketleri', 'faturalar', 'belge_kayitlari')
     and coalesce(v ->> 'islemId', '') = '' then
    return 'Kaydın işlem kimliği eksik.';
  end if;
  return null;
end;
$$;

-- Yılın satırlarını tek çağrıda (büyük yıllarda birkaç sayfada) okur: tablo tablo, kimlik sırasıyla en fazla
-- `sinir` satır. `sonra` > 0 ise yalnızca o revizyondan sonra değişen (silinenler dahil) satırlar gelir.
-- Yanıt: {revizyon, surum, satirlar: [[tablo, id, veri, sira, silindi], ...], devam: [tablo, id] | null}.
-- `devam` doluysa sonraki sayfa için `imlec_tablo`/`imlec_id` olarak geri gönderilir. Revizyon satırlardan önce
-- okunur: arada başka bir yazış girerse onun satırları da gelebilir, bir sonraki artımlı okuma eksiği tamamlar.
create or replace function public.donem_oku(f text, y integer, sonra bigint, imlec_tablo text default null, imlec_id text default null, sinir integer default 10000)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  tablolar text[] := public.kayit_tablolari();
  d public.donem_durumu%rowtype;
  t text;
  i integer;
  bas integer := 1;
  kalan integer := least(greatest(coalesce(sinir, 10000), 1), 20000);
  parca jsonb;
  adet integer;
  satirlar jsonb := '[]'::jsonb;
  son_id text;
begin
  if not public.firma_erisimi(f) then
    raise exception using errcode = 'MU403', message = 'Bu firmaya erişim yetkiniz yok.';
  end if;
  select * into d from public.donem_durumu where firma_id = f and yil = y;
  if not found then
    return jsonb_build_object('revizyon', 0, 'surum', 0, 'satirlar', '[]'::jsonb, 'devam', null);
  end if;
  if imlec_tablo is not null then
    bas := array_position(tablolar, imlec_tablo);
    if bas is null then
      raise exception using errcode = 'MU422', message = 'Geçersiz okuma imleci.';
    end if;
  end if;
  for i in bas .. array_length(tablolar, 1) loop
    t := tablolar[i];
    execute format($q$
      select coalesce(jsonb_agg(jsonb_build_array($6, s.id, s.veri, s.sira, s.silindi) order by s.id), '[]'::jsonb), count(*), max(s.id)
      from (
        select k.id, k.veri, k.sira, k.silindi from public.%I k
        where k.firma_id = $1 and k.yil = $2 and k.rev > $3 and ($3 > 0 or not k.silindi)
          and ($4::text is null or k.id > $4)
        order by k.id
        limit $5
      ) s$q$, t)
    into parca, adet, son_id
    using f, y, sonra, case when i = bas then imlec_id end, kalan, t;
    satirlar := satirlar || parca;
    kalan := kalan - adet;
    if kalan <= 0 then
      return jsonb_build_object('revizyon', d.revizyon, 'surum', d.surum, 'satirlar', satirlar, 'devam', jsonb_build_array(t, son_id));
    end if;
  end loop;
  return jsonb_build_object('revizyon', d.revizyon, 'surum', d.surum, 'satirlar', satirlar, 'devam', null);
end;
$$;

-- Hesapların (kasa ya da banka) yıl içindeki en düşük gün sonu bakiyesi.
create or replace function public.en_dusuk_bakiyeler(f text, y integer, tablo text, kolon text, hesaplar text[])
returns table (hesap text, tarih text, bakiye numeric)
language plpgsql stable set search_path = public as $$
begin
  return query execute format($q$
    select distinct on (b.hesap) b.hesap, b.tarih, b.bakiye from (
      select g.hesap, g.tarih, sum(g.gun) over (partition by g.hesap order by g.tarih) as bakiye from (
        select %1$I as hesap, k.tarih, sum(coalesce(k.giris, 0) - coalesce(k.cikis, 0)) as gun
        from public.%2$I k
        where k.firma_id = $1 and k.yil = $2 and not k.silindi and %1$I = any ($3)
        group by 1, 2
      ) g
    ) b
    order by b.hesap, b.bakiye, b.tarih$q$, kolon, tablo) using f, y, hesaplar;
end;
$$;

-- Kasa/banka eksi bakiye kuralı (ARTIK KULLANILMIYOR: kasa ve banka eksiye düşebilir; `donem_yaz` çağırmaz): değişiklikten sonra hesabın en düşük gün
-- sonu bakiyesi eksiyse ve önceki en düşükten (en fazla 0) daha kötüyse yazış reddedilir. Önceden eksi olan
-- (ör. aktarılmış eski) günler, durumu kötüleştirmeyen işlemleri engellemez.
create or replace function public.bakiye_denetle(f text, y integer, tablo text, kolon text, kart_tablosu text, hesaplar text[], once jsonb, tur text)
returns void
language plpgsql stable set search_path = public as $$
declare
  r record;
  ad text;
begin
  for r in select * from public.en_dusuk_bakiyeler(f, y, tablo, kolon, hesaplar) loop
    if r.bakiye < 0 and r.bakiye < least(0, coalesce((once ->> r.hesap)::numeric, 0)) then
      execute format('select veri ->> ''ad'' from public.%I where firma_id = $1 and yil = $2 and id = $3', kart_tablosu)
        into ad using f, y, r.hesap;
      raise exception using errcode = 'MU422', message = format(
        '%s %s tarihinde eksi bakiyeye düşer (%s TL). %s hiçbir gün eksi bakiye veremez.',
        coalesce(ad, tur), to_char(r.tarih::date, 'DD.MM.YYYY'),
        replace(to_char(r.bakiye / 100.0, 'FM999999999990.00'), '.', ','),
        case when tur = 'Kasa' then 'Kasa' else 'Vadesiz hesap' end);
    end if;
  end loop;
end;
$$;

-- Bir yıla değişiklik yazar. `degisiklikler` = [{t: tablo, id, v: kayıt ya da null (silme), s: sıra}].
-- `beklenen` istemcinin bildiği revizyondur; sunucudaki farklıysa MU409 (çakışma) döner ve hiçbir şey yazılmaz.
-- Hata kodları: MU403 yetki, MU409 çakışma, MU422 kural ihlali, MU426 eski uygulama sürümü, MU428 taşıma durumu.
create or replace function public.donem_yaz(f text, y integer, beklenen bigint, istemci_surum integer, aksiyon text, degisiklikler jsonb)
returns bigint
language plpgsql security definer set search_path = public as $$
declare
  yonetici boolean := public.yonetici_mi();
  tasima boolean := aksiyon = 'tasima';
  tasima_durumu text;
  mevcut public.donem_durumu%rowtype;
  yeni bigint;
  t text;
  adet integer;
  silinen integer;
  hata record;
begin
  if not public.firma_yazma(f) then
    raise exception using errcode = 'MU403', message = 'Bu firmada değişiklik yetkiniz yok.';
  end if;
  if y is null or y < 2000 or y > 2100 then
    raise exception using errcode = 'MU422', message = 'Geçersiz çalışma yılı.';
  end if;
  if degisiklikler is null or jsonb_typeof(degisiklikler) <> 'array' then
    raise exception using errcode = 'MU422', message = 'Geçersiz değişiklik listesi.';
  end if;
  select durum into tasima_durumu from public.firma_tasima where firma_id = f;
  if tasima then
    if tasima_durumu is distinct from 'tasiniyor' then
      raise exception using errcode = 'MU428', message = 'Veri taşıması başlatılmamış ya da bitmiş.';
    end if;
  elsif tasima_durumu is distinct from 'tamam' then
    raise exception using errcode = 'MU428', message = 'Bu firmanın verisi henüz yeni yapıya taşınmadı. Sayfayı yenileyin.';
  end if;
  if not yonetici and coalesce(aksiyon, '') ~ '(^|,)(zirve-aktar|site-sifirla)(,|$)' then
    raise exception using errcode = 'MU403', message = 'Bu işlemi yalnızca yönetici yapabilir.';
  end if;

  -- Biçim: her öğe {t, id, v, s}; tablo listede, kimlik kaydınkiyle aynı, bir kayıt bir kez.
  select c ->> 't' as t, c ->> 'id' as id into hata
  from jsonb_array_elements(degisiklikler) c
  where jsonb_typeof(c) <> 'object'
     or not coalesce(c ->> 't' = any (public.kayit_tablolari()), false)
     or coalesce(c ->> 'id', '') = ''
     or coalesce(jsonb_typeof(c -> 'v'), 'yok') not in ('object', 'null')
     or (jsonb_typeof(c -> 'v') = 'object' and (
          coalesce(jsonb_typeof(c -> 's'), 'yok') <> 'number'
          or c ->> 'id' is distinct from case c ->> 't'
               when 'devirler' then c -> 'v' ->> 'kaynakYil'
               when 'cari_turleri' then c -> 'v' ->> 'kod'
               else c -> 'v' ->> 'id' end))
  limit 1;
  if found then
    raise exception using errcode = 'MU422', message = 'Geçersiz kayıt biçimi.', detail = coalesce(hata.t, '?') || '/' || coalesce(hata.id, '?');
  end if;
  if exists (select 1 from jsonb_array_elements(degisiklikler) c group by c ->> 't', c ->> 'id' having count(*) > 1) then
    raise exception using errcode = 'MU422', message = 'Aynı kayıt bir yazışta iki kez değiştirilemez.';
  end if;

  adet := jsonb_array_length(degisiklikler);
  select count(*) into silinen from jsonb_array_elements(degisiklikler) c where jsonb_typeof(c -> 'v') = 'null';
  -- Yönetici olmayanın toplu değişikliği/silmesi (veriyi boşaltma, büyük aktarım) reddedilir.
  if not yonetici then
    if adet > 5000 then
      raise exception using errcode = 'MU422', message = 'Tek seferde çok fazla kayıt değişiyor; bunu yalnızca yönetici yapabilir.';
    end if;
    if silinen > 1000 or silinen + coalesce((
         select sum(g.silinen) from public.donem_gunlugu g
         where g.kullanici = auth.uid() and g.zaman > now() - interval '1 hour'), 0) > 3000 then
      raise exception using errcode = 'MU422', message = 'Kısa sürede çok fazla kayıt siliniyor; toplu silmeyi yalnızca yönetici yapabilir.';
    end if;
  end if;

  -- Kayıt kuralları: yalnızca içeriği değişen kayıtlar denetlenir (yalnızca sırası değişen eski kayıt, ör. kuraldan
  -- önce aktarılmış veri, yeniden yazılabilsin). Taşımada eski veri olduğu gibi alınır.
  if not tasima then
    for t in select distinct c ->> 't' from jsonb_array_elements(degisiklikler) c loop
      execute format($q$
        select c ->> 'id' as id, public.kayit_hatasi($3, $2, c -> 'v') as mesaj
        from jsonb_array_elements($4) c
        left join public.%I k on k.firma_id = $1 and k.yil = $2 and k.id = c ->> 'id' and not k.silindi
        where c ->> 't' = $3 and jsonb_typeof(c -> 'v') = 'object' and k.veri is distinct from c -> 'v'
          and public.kayit_hatasi($3, $2, c -> 'v') is not null
        limit 1$q$, t)
      into hata using f, y, t, degisiklikler;
      if hata.mesaj is not null then
        raise exception using errcode = 'MU422', message = hata.mesaj, detail = t || '/' || hata.id;
      end if;
    end loop;
  end if;

  -- Revizyon kilidi: aynı yıla aynı anda tek yazış.
  insert into public.donem_durumu (firma_id, yil, revizyon, surum) values (f, y, 0, coalesce(istemci_surum, 6))
  on conflict do nothing;
  select * into mevcut from public.donem_durumu d where d.firma_id = f and d.yil = y for update;
  if coalesce(istemci_surum, 0) < mevcut.surum then
    raise exception using errcode = 'MU426', message = 'Uygulamanın eski bir sürümü açık. Kaydetmek için sayfayı yenileyin.';
  end if;
  if mevcut.revizyon <> beklenen then
    raise exception using errcode = 'MU409', message = 'Veri bu arada başka bir yerden değişti.';
  end if;
  yeni := mevcut.revizyon + 1;

  -- Kasa/banka eksi bakiyeye düşebilir: gün sonu bakiye denetimi yapılmaz.

  for t in select distinct c ->> 't' from jsonb_array_elements(degisiklikler) c loop
    if not tasima then
      execute format($q$
        insert into public.kayit_gecmisi (firma_id, yil, tablo, kayit_id, rev, eski, silme, kullanici)
        select $1, $2, $3, k.id, k.rev, k.veri, jsonb_typeof(c -> 'v') = 'null', auth.uid()
        from jsonb_array_elements($4) c
        join public.%I k on k.firma_id = $1 and k.yil = $2 and k.id = c ->> 'id'
        where c ->> 't' = $3 and not k.silindi and k.veri is distinct from c -> 'v'$q$, t)
      using f, y, t, degisiklikler;
    end if;
    execute format($q$
      insert into public.%I as k (firma_id, yil, id, veri, sira, rev, silindi, guncelleyen, guncelleme)
      select $1, $2, c ->> 'id', c -> 'v', (c ->> 's')::double precision, $3, false, auth.uid(), now()
      from jsonb_array_elements($4) c
      where c ->> 't' = $5 and jsonb_typeof(c -> 'v') = 'object'
      on conflict (firma_id, yil, id) do update set
        veri = excluded.veri, sira = excluded.sira, rev = excluded.rev, silindi = false,
        guncelleyen = excluded.guncelleyen, guncelleme = excluded.guncelleme$q$, t)
    using f, y, yeni, degisiklikler, t;
    execute format($q$
      update public.%I k set silindi = true, rev = $3, guncelleyen = auth.uid(), guncelleme = now()
      from jsonb_array_elements($4) c
      where c ->> 't' = $5 and jsonb_typeof(c -> 'v') = 'null'
        and k.firma_id = $1 and k.yil = $2 and k.id = c ->> 'id' and not k.silindi$q$, t)
    using f, y, yeni, degisiklikler, t;
  end loop;

  update public.donem_durumu d
  set revizyon = yeni, surum = greatest(d.surum, coalesce(istemci_surum, d.surum)), guncelleyen = auth.uid(), guncelleme = now()
  where d.firma_id = f and d.yil = y;
  insert into public.donem_gunlugu (firma_id, yil, revizyon, kullanici, eposta, islem, boyut, degisen, silinen)
  values (f, y, yeni, auth.uid(), (select u.eposta from public.uyeler u where u.user_id = auth.uid()),
          left(coalesce(nullif(aksiyon, ''), 'islem'), 200), octet_length(degisiklikler::text), adet - silinen, silinen);
  return yeni;
end;
$$;

-- Taşımayı başlatır: eski sürümler artık blok satırına yazamaz (sürüm 6 işareti), yarım kalmış önceki denemenin
-- kopyaları temizlenir (asıl veri `donemler` satırında durur). Başka bir oturum son 10 dakikada başlattıysa bekletir.
create or replace function public.tasima_baslat(f text) returns void
language plpgsql security definer set search_path = public as $$
declare
  m public.firma_tasima%rowtype;
  t text;
begin
  if not public.firma_yazma(f) then
    raise exception using errcode = 'MU403', message = 'Bu firmada değişiklik yetkiniz yok.';
  end if;
  select * into m from public.firma_tasima where firma_id = f for update;
  if found and m.durum = 'tamam' then
    raise exception using errcode = 'MU428', message = 'Bu firmanın verisi zaten taşındı.';
  end if;
  if found and m.tasiyan is distinct from auth.uid() and m.baslama > now() - interval '10 minutes' then
    raise exception using errcode = 'MU428', message = 'Veriler başka bir oturumda taşınıyor; birkaç dakika bekleyin.';
  end if;
  if not found then
    update public.donemler set surum = 6, revizyon = revizyon + 1 where firma_id = f and surum < 6;
    insert into public.firma_tasima (firma_id, durum, tasiyan) values (f, 'tasiniyor', auth.uid());
  else
    update public.firma_tasima set baslama = now(), tasiyan = auth.uid() where firma_id = f;
  end if;
  foreach t in array public.kayit_tablolari() loop
    execute format('delete from public.%I where firma_id = $1', t) using f;
  end loop;
  delete from public.donem_durumu where firma_id = f;
end;
$$;

-- Taşımayı bitirir: her yılın her tablosundaki kayıt sayısı istemcinin taşıdığıyla aynı olmalı.
-- `sayilar` = {"2026": {"cari_hareketleri": 120, ...}, ...}
create or replace function public.tasima_bitir(f text, sayilar jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  y text;
  t text;
  beklenen bigint;
  bulunan bigint;
begin
  if not public.firma_yazma(f) then
    raise exception using errcode = 'MU403', message = 'Bu firmada değişiklik yetkiniz yok.';
  end if;
  if not exists (select 1 from public.firma_tasima where firma_id = f and durum = 'tasiniyor') then
    raise exception using errcode = 'MU428', message = 'Veri taşıması başlatılmamış ya da bitmiş.';
  end if;
  if (select count(*) from public.donem_durumu where firma_id = f) <> (select count(*) from jsonb_object_keys(sayilar)) then
    raise exception using errcode = 'MU422', message = 'Taşınan yıl sayısı eksik.';
  end if;
  for y in select jsonb_object_keys(sayilar) loop
    foreach t in array public.kayit_tablolari() loop
      beklenen := coalesce((sayilar -> y ->> t)::bigint, 0);
      execute format('select count(*) from public.%I where firma_id = $1 and yil = $2 and not silindi', t)
        into bulunan using f, y::integer;
      if bulunan <> beklenen then
        raise exception using errcode = 'MU422', message = format('Taşıma doğrulanamadı: %s yılı %s tablosunda %s kayıt bekleniyordu, %s bulundu.', y, t, beklenen, bulunan);
      end if;
    end loop;
  end loop;
  update public.firma_tasima set durum = 'tamam', bitis = now() where firma_id = f;
end;
$$;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'donem_durumu'
  ) then
    alter publication supabase_realtime add table public.donem_durumu;
  end if;
end $$;

-- ---------------------------------------------------------------- Belgeler (dosya deposu)
insert into storage.buckets (id, name, public, file_size_limit)
values ('belgeler', 'belgeler', false, 10485760)
on conflict (id) do nothing;

-- Belge dosyaları firma klasöründe tutulur (`<firma>/<belge kimliği>`). Firma ayrımından önce yüklenmiş,
-- klasörsüz dosyalar Merkez'e aittir.
create or replace function public.belge_firmasi(ad text) returns text
language sql immutable as $$
  select case when position('/' in ad) > 0 then split_part(ad, '/', 1) else 'merkez' end;
$$;

drop policy if exists belgeler_oku on storage.objects;
create policy belgeler_oku on storage.objects for select to authenticated
  using (bucket_id = 'belgeler' and public.firma_erisimi(public.belge_firmasi(name)));
drop policy if exists belgeler_yukle on storage.objects;
create policy belgeler_yukle on storage.objects for insert to authenticated
  with check (bucket_id = 'belgeler' and public.firma_yazma(public.belge_firmasi(name)));
drop policy if exists belgeler_guncelle on storage.objects;
create policy belgeler_guncelle on storage.objects for update to authenticated
  using (bucket_id = 'belgeler' and public.firma_yazma(public.belge_firmasi(name)))
  with check (bucket_id = 'belgeler' and public.firma_yazma(public.belge_firmasi(name)));
drop policy if exists belgeler_sil on storage.objects;
create policy belgeler_sil on storage.objects for delete to authenticated
  using (bucket_id = 'belgeler' and public.firma_yazma(public.belge_firmasi(name)));

-- ---------------------------------------------------------------- Yetkiler
-- Yeni Supabase projelerinde tablolar Data API'ye kendiliğinden açılmaz; yalnızca giriş yapmış
-- kullanıcılara (authenticated) gereken yetkiler verilir. Satır erişimini yine RLS kuralları belirler.
grant usage on schema public to authenticated;
grant select, update, delete on public.uyeler to authenticated;
grant select, insert, update on public.donemler to authenticated;
grant select on public.firmalar to authenticated;
grant select, insert, update, delete on public.firma_yetkileri to authenticated;
grant select, insert on public.davetler to authenticated;
grant select on public.donem_gunlugu to authenticated;
grant select on public.donem_gecmisi to authenticated;
grant execute on function public.onayli_uye(), public.yonetici_mi(), public.sifre_degistirildi(), public.firma_erisimi(text), public.firma_yazma(text), public.belge_firmasi(text) to authenticated;
grant select on public.firma_tasima, public.donem_durumu, public.kayit_gecmisi to authenticated;
do $$
declare
  t text;
begin
  foreach t in array public.kayit_tablolari() loop
    execute format('grant select on public.%I to authenticated', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;
revoke execute on function public.donem_yaz(text, integer, bigint, integer, text, jsonb), public.tasima_baslat(text), public.tasima_bitir(text, jsonb) from public, anon;
grant execute on function public.donem_yaz(text, integer, bigint, integer, text, jsonb), public.tasima_baslat(text), public.tasima_bitir(text, jsonb) to authenticated;
revoke execute on function public.donem_oku(text, integer, bigint, text, text, integer) from public, anon;
grant execute on function public.donem_oku(text, integer, bigint, text, text, integer) to authenticated;
-- İç fonksiyonlar dışarıdan çağrılamaz.
revoke execute on function public.donem_gecmisi_seyrelt(text, integer) from public, anon, authenticated;
revoke execute on function public.en_dusuk_bakiyeler(text, integer, text, text, text[]), public.bakiye_denetle(text, integer, text, text, text, text[], jsonb, text) from public, anon, authenticated;
revoke all on public.uyeler, public.donemler, public.donem_gecmisi, public.firmalar, public.firma_yetkileri, public.davetler, public.donem_gunlugu, public.firma_tasima, public.donem_durumu, public.kayit_gecmisi from anon;

-- ---------------------------------------------------------------- Zirve'den şimdi eşitle
-- Ayarlar sayfasındaki düğme `zirve_esitleme`ye bir istek yazar; Zirve bilgisayarındaki program
-- (`tools/zirve-senkron`, dinleyici) birkaç saniyede bir `zirve_esitle_al` ile sorar, isteği çalıştırır ve ilerlemeyi
-- `zirve_esitle_bildir` ile yazar. Tablolara doğrudan erişim yoktur; fonksiyonları yalnızca yönetici çağırabilir.
create table if not exists public.zirve_esitleme (
  id uuid primary key default gen_random_uuid(),
  firma_id text not null references public.firmalar (id),
  yillar integer[] not null,
  durum text not null default 'bekliyor' check (durum in ('bekliyor', 'calisiyor', 'tamam', 'hata')),
  ilerleme jsonb not null default '{}'::jsonb,
  isteyen uuid default auth.uid(),
  istek timestamptz not null default now(),
  baslama timestamptz,
  bitis timestamptz,
  guncelleme timestamptz not null default now()
);
-- Firma başına aynı anda tek açık istek.
create unique index if not exists zirve_esitleme_acik on public.zirve_esitleme (firma_id) where durum in ('bekliyor', 'calisiyor');
create index if not exists zirve_esitleme_son on public.zirve_esitleme (firma_id, istek desc);
alter table public.zirve_esitleme enable row level security;

-- Zirve bilgisayarındaki dinleyicinin son görülme zamanı.
create table if not exists public.zirve_dinleyici (
  firma_id text primary key references public.firmalar (id),
  son_gorulme timestamptz not null default now()
);
alter table public.zirve_dinleyici enable row level security;

-- Programı yarıda kesilmiş (2 dakikadır haber vermeyen) istek kapatılır.
create or replace function public.zirve_esitle_yarim_kapat(f text) returns void
language sql security definer set search_path = public as $$
  update public.zirve_esitleme
  set durum = 'hata', bitis = now(), guncelleme = now(), ilerleme = ilerleme || '{"hata": "yarida-kaldi"}'::jsonb
  where firma_id = f and durum = 'calisiyor' and guncelleme < now() - interval '2 minutes';
$$;

create or replace function public.zirve_esitle_iste(f text, istenen integer[]) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  kimlik uuid;
begin
  if not public.yonetici_mi() then
    raise exception using errcode = 'MU403', message = 'Bu işlemi yalnızca yönetici yapabilir.';
  end if;
  if coalesce(array_length(istenen, 1), 0) not between 1 and 3
     or exists (select 1 from unnest(istenen) y where y is null or y < 2000 or y > 2100) then
    raise exception using errcode = 'MU422', message = 'Geçersiz çalışma yılı.';
  end if;
  perform public.zirve_esitle_yarim_kapat(f);
  insert into public.zirve_esitleme (firma_id, yillar) values (f, istenen)
  on conflict (firma_id) where durum in ('bekliyor', 'calisiyor') do nothing
  returning id into kimlik;
  -- Zaten açık bir istek varsa o izlenir.
  if kimlik is null then
    select id into kimlik from public.zirve_esitleme where firma_id = f and durum in ('bekliyor', 'calisiyor');
  end if;
  delete from public.zirve_esitleme where firma_id = f and istek < now() - interval '90 days';
  return kimlik;
end;
$$;

-- Dinleyici: görüldüğünü bildirir, bekleyen istek varsa üstlenir.
create or replace function public.zirve_esitle_al(f text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r public.zirve_esitleme%rowtype;
begin
  if not public.yonetici_mi() then
    raise exception using errcode = 'MU403', message = 'Bu işlemi yalnızca yönetici yapabilir.';
  end if;
  insert into public.zirve_dinleyici as d (firma_id) values (f)
  on conflict (firma_id) do update set son_gorulme = now() where d.son_gorulme < now() - interval '20 seconds';
  update public.zirve_esitleme set durum = 'calisiyor', baslama = now(), guncelleme = now()
  where id = (select id from public.zirve_esitleme where firma_id = f and durum = 'bekliyor' order by istek limit 1 for update skip locked)
  returning * into r;
  if r.id is null then
    return null;
  end if;
  return jsonb_build_object('id', r.id, 'yillar', r.yillar);
end;
$$;

create or replace function public.zirve_esitle_bildir(kimlik uuid, yeni_durum text, yeni_ilerleme jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.yonetici_mi() then
    raise exception using errcode = 'MU403', message = 'Bu işlemi yalnızca yönetici yapabilir.';
  end if;
  if yeni_durum not in ('calisiyor', 'tamam', 'hata') or jsonb_typeof(yeni_ilerleme) is distinct from 'object' or octet_length(yeni_ilerleme::text) > 20000 then
    raise exception using errcode = 'MU422', message = 'Geçersiz eşitleme durumu.';
  end if;
  update public.zirve_esitleme e
  set durum = yeni_durum, ilerleme = yeni_ilerleme, guncelleme = now(), bitis = case when yeni_durum = 'calisiyor' then null else now() end
  where e.id = kimlik and e.durum = 'calisiyor';
  -- Uzun süren eşitlemede de dinleyici açık görünsün.
  update public.zirve_dinleyici d set son_gorulme = now()
  from public.zirve_esitleme e where e.id = kimlik and d.firma_id = e.firma_id;
end;
$$;

-- Ayarlar sayfası: son istek ve dinleyicinin kaç saniye önce görüldüğü (saat farkından etkilenmesin diye sunucuda).
create or replace function public.zirve_esitle_durumu(f text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.yonetici_mi() then
    raise exception using errcode = 'MU403', message = 'Bu işlemi yalnızca yönetici yapabilir.';
  end if;
  perform public.zirve_esitle_yarim_kapat(f);
  return jsonb_build_object(
    'gorulme', (select extract(epoch from now() - son_gorulme)::integer from public.zirve_dinleyici where firma_id = f),
    'istek', (
      select jsonb_build_object('id', e.id, 'yillar', e.yillar, 'durum', e.durum, 'ilerleme', e.ilerleme, 'istek', e.istek, 'bitis', e.bitis,
                                'gecen', extract(epoch from coalesce(e.bitis, now()) - e.istek)::integer)
      from public.zirve_esitleme e where e.firma_id = f order by e.istek desc limit 1));
end;
$$;

revoke all on public.zirve_esitleme, public.zirve_dinleyici from anon, authenticated;
revoke execute on function public.zirve_esitle_yarim_kapat(text) from public, anon, authenticated;
revoke execute on function public.zirve_esitle_iste(text, integer[]), public.zirve_esitle_al(text), public.zirve_esitle_bildir(uuid, text, jsonb), public.zirve_esitle_durumu(text) from public, anon;
grant execute on function public.zirve_esitle_iste(text, integer[]), public.zirve_esitle_al(text), public.zirve_esitle_bildir(uuid, text, jsonb), public.zirve_esitle_durumu(text) to authenticated;
notify pgrst, 'reload schema';
