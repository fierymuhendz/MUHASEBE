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

-- Yeni auth kullanıcısı → üye kaydı (ilk kullanıcı yönetici ve onaylı, diğerleri onay bekler)
create or replace function public.yeni_uye() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  ilk boolean;
begin
  select not exists (select 1 from public.uyeler) into ilk;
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

-- Kullanıcı adıyla giriş: yeni kullanıcılar e-postasız açılır (arka planda ad@kullanici.muhasebe.invalid).
-- Gerçek e-postayla açılmış eski hesaplar da "@" öncesini kullanıcı adı olarak yazıp girebilsin diye
-- giriş ekranı bu fonksiyonla e-postayı bulur. Yalnızca tek eşleşme varsa döner.
create or replace function public.giris_epostasi(ad text) returns text
language sql stable security definer set search_path = public as $$
  select min(eposta) from public.uyeler
  where split_part(eposta, '@', 1) = lower(trim(ad))
  having count(*) = 1;
$$;

-- E-posta doğrulaması kullanılmıyor: doğrulama bekleyen hesaplar doğrulanmış sayılır
-- (veri görmek için yine yönetici onayı gerekir).
update auth.users set email_confirmed_at = now() where email_confirmed_at is null;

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

drop policy if exists donemler_oku on public.donemler;
create policy donemler_oku on public.donemler for select to authenticated using (public.onayli_uye());
drop policy if exists donemler_ekle on public.donemler;
create policy donemler_ekle on public.donemler for insert to authenticated with check (public.onayli_uye());
drop policy if exists donemler_guncelle on public.donemler;
create policy donemler_guncelle on public.donemler for update to authenticated
  using (public.onayli_uye()) with check (public.onayli_uye());
-- Silme politikası yok: çalışma yılı verisi uygulamadan silinemez.

-- Her değişiklikten önceki hali saklanır (yanlışlıkla ezilen veri geri alınabilsin)
create table if not exists public.donem_gecmisi (
  id bigint generated always as identity primary key,
  yil integer not null,
  revizyon bigint not null,
  veri jsonb not null,
  surum integer not null,
  kaydedilme timestamptz not null default now(),
  guncelleyen uuid
);
alter table public.donem_gecmisi enable row level security;
drop policy if exists gecmis_oku on public.donem_gecmisi;
create policy gecmis_oku on public.donem_gecmisi for select to authenticated using (public.yonetici_mi());

create or replace function public.donem_gecmise_yaz() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- Her yazışı değil, en fazla 10 dakikada bir önceki hali saklar (yer kaplamasın).
  if not exists (
    select 1 from public.donem_gecmisi
    where yil = old.yil and kaydedilme > now() - interval '10 minutes'
  ) then
    insert into public.donem_gecmisi (yil, revizyon, veri, surum, guncelleyen)
    values (old.yil, old.revizyon, old.veri, old.surum, old.guncelleyen);
  end if;
  new.guncelleme := now();
  new.guncelleyen := auth.uid();
  return new;
end;
$$;
drop trigger if exists donem_gecmis_tetik on public.donemler;
create trigger donem_gecmis_tetik before update on public.donemler
  for each row execute function public.donem_gecmise_yaz();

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

drop policy if exists belgeler_oku on storage.objects;
create policy belgeler_oku on storage.objects for select to authenticated
  using (bucket_id = 'belgeler' and public.onayli_uye());
drop policy if exists belgeler_yukle on storage.objects;
create policy belgeler_yukle on storage.objects for insert to authenticated
  with check (bucket_id = 'belgeler' and public.onayli_uye());
drop policy if exists belgeler_guncelle on storage.objects;
create policy belgeler_guncelle on storage.objects for update to authenticated
  using (bucket_id = 'belgeler' and public.onayli_uye());
drop policy if exists belgeler_sil on storage.objects;
create policy belgeler_sil on storage.objects for delete to authenticated
  using (bucket_id = 'belgeler' and public.onayli_uye());

-- ---------------------------------------------------------------- Yetkiler
-- Yeni Supabase projelerinde tablolar Data API'ye kendiliğinden açılmaz; yalnızca giriş yapmış
-- kullanıcılara (authenticated) gereken yetkiler verilir. Satır erişimini yine RLS kuralları belirler.
grant usage on schema public to authenticated;
grant select, update, delete on public.uyeler to authenticated;
grant select, insert, update on public.donemler to authenticated;
grant select on public.donem_gecmisi to authenticated;
grant execute on function public.onayli_uye(), public.yonetici_mi(), public.sifre_degistirildi() to authenticated;
grant execute on function public.giris_epostasi(text) to anon, authenticated;
revoke all on public.uyeler, public.donemler, public.donem_gecmisi from anon;
