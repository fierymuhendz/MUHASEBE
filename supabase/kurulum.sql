-- ============================================================================
-- Muhasebe: Supabase kurulumu (bulut veritabanı, giriş ve belge deposu)
--
-- Supabase panelinde: SQL Editor → New query → bu dosyanın tamamını yapıştır → Run.
-- Tekrar çalıştırmak güvenlidir: var olan tablo ve veriler silinmez.
--
-- Güvenlik modeli:
--  * Herkes kayıt olabilse bile, yönetici ONAYLAMADIĞI kullanıcı hiçbir veriyi göremez/yazamaz.
--  * İlk kayıtlı kullanıcı otomatik olarak onaylı yöneticidir.
--  * Veriler çalışma yılı başına tek satır (jsonb) olarak tutulur; her yazışta `revizyon` artar,
--    eski revizyona dayanan yazış reddedilir (iki cihazın birbirinin değişikliğini ezmemesi için).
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
-- İç fonksiyonlar dışarıdan çağrılamaz.
revoke execute on function public.donem_gecmisi_seyrelt(text, integer) from public, anon, authenticated;
revoke all on public.uyeler, public.donemler, public.donem_gecmisi, public.firmalar, public.firma_yetkileri, public.davetler, public.donem_gunlugu from anon;
