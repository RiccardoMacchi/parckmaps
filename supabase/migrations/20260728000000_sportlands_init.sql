-- =====================================================================
-- SportLands · Schema completo dei luoghi sportivi (setup DB da zero).
--
-- Esegui UNA VOLTA nel SQL Editor di un progetto Supabase nuovo e vuoto.
-- Crea tutto: tabelle, colonna sport_types, RLS, RPC geospaziali con
-- filtro per sport e bucket foto. Idempotente: può essere rieseguito.
--
-- Contributi utente previsti: aggiunta di nuovi luoghi (parks), foto
-- (park_photos, con moderazione) e segnalazioni (park_reports).
--
-- Nota: la tabella `impianti_sportivi` (fonte dati esterna da cui importi
-- i luoghi) NON fa parte di questo schema: creala/popolala a parte e poi
-- sincronizzala dentro `parks` con lo script di import.
-- =====================================================================

-- Estensioni: PostGIS (geo) e pgcrypto (gen_random_uuid).
create extension if not exists postgis;
create extension if not exists pgcrypto;

-- Helper: aggiorna updated_at a ogni UPDATE.
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ------------------------------ parks --------------------------------
create table if not exists public.parks (
  id                   uuid primary key default gen_random_uuid(),
  name                 text not null check (char_length(name) between 2 and 120),
  slug                 text,
  latitude             double precision not null check (latitude  between  -90 and  90),
  longitude            double precision not null check (longitude between -180 and 180),
  address              text,
  city                 text,
  region               text,
  country_code         text check (country_code is null or country_code ~ '^[A-Za-z]{2}$'),
  description          text check (description is null or char_length(description) <= 2000),
  source               text not null default 'user'
                         check (source in ('user', 'openstreetmap', 'google')),
  external_source_type text,
  external_source_id   text,
  external_tags        jsonb,
  -- Sport praticabili nel luogo (testo libero, es. "swimming,tennis").
  -- L'app lo interpreta in SportType[] via parseSports; il filtro per sport
  -- è applicato lato client.
  sports               text,
  verification_status  text not null default 'pending'
                         check (verification_status in ('pending', 'verified', 'rejected', 'archived')),
  visibility           text not null default 'public'
                         check (visibility in ('public', 'community', 'private')),
  access_type          text default 'unknown'
                         check (access_type in ('free', 'restricted', 'paid', 'unknown')),
  surface_type         text default 'unknown'
                         check (surface_type in ('rubber', 'grass', 'sand', 'concrete', 'gravel', 'wood', 'other', 'unknown')),
  lighting             boolean,
  opening_hours        text,
  created_by           uuid references auth.users (id) on delete set null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  last_verified_at     timestamptz,
  last_synced_at       timestamptz,
  location             geography(point, 4326) generated always as
                         (st_setsrid(st_makepoint(longitude, latitude), 4326)::geography) stored,
  constraint parks_imported_public
    check (source = 'user' or visibility = 'public'),
  constraint parks_external_key_pair
    check ((external_source_type is null) = (external_source_id is null))
);

-- Chiave univoca per import idempotente (upsert ON CONFLICT).
do $$ begin
  alter table public.parks
    add constraint parks_external_key_unique
    unique (source, external_source_type, external_source_id);
exception when duplicate_table or duplicate_object then null;
end $$;

create index if not exists parks_location_gix on public.parks using gist (location);
create index if not exists parks_visibility_idx on public.parks (visibility, verification_status);
create index if not exists parks_created_by_idx on public.parks (created_by);

drop trigger if exists trg_parks_touch on public.parks;
create trigger trg_parks_touch
  before update on public.parks
  for each row execute function public.touch_updated_at();

-- ---------------------------- park_photos ----------------------------
create table if not exists public.park_photos (
  id                uuid primary key default gen_random_uuid(),
  park_id           uuid not null references public.parks (id) on delete cascade,
  storage_path      text not null,
  thumbnail_path    text,
  uploaded_by       uuid references auth.users (id) on delete set null,
  moderation_status text not null default 'pending'
                      check (moderation_status in ('pending', 'approved', 'rejected')),
  created_at        timestamptz not null default now()
);
create index if not exists park_photos_park_idx on public.park_photos (park_id);

-- --------------------------- park_favorites --------------------------
create table if not exists public.park_favorites (
  user_id    uuid not null references auth.users (id) on delete cascade,
  park_id    uuid not null references public.parks (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, park_id)
);

-- ---------------------------- park_reports ---------------------------
create table if not exists public.park_reports (
  id         uuid primary key default gen_random_uuid(),
  park_id    uuid not null references public.parks (id) on delete cascade,
  user_id    uuid references auth.users (id) on delete set null,
  reason     text not null check (reason in (
    'not_existing', 'wrong_info', 'duplicate', 'inappropriate', 'other'
  )),
  details    text check (details is null or char_length(details) <= 1000),
  status     text not null default 'open'
               check (status in ('open', 'resolved', 'dismissed')),
  created_at timestamptz not null default now()
);
create index if not exists park_reports_park_idx on public.park_reports (park_id);

-- ---------------------------- park_admins ----------------------------
create table if not exists public.park_admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.is_park_admin()
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.park_admins where user_id = auth.uid());
$$;

-- =====================================================================
-- Row Level Security
-- =====================================================================
alter table public.parks          enable row level security;
alter table public.park_photos    enable row level security;
alter table public.park_favorites enable row level security;
alter table public.park_reports   enable row level security;
alter table public.park_admins    enable row level security;

create or replace function public.can_read_park(p public.parks)
returns boolean
language sql stable set search_path = public as $$
  select
    (p.visibility = 'public'    and p.verification_status in ('pending', 'verified'))
    or (p.visibility = 'community' and auth.uid() is not null
        and p.verification_status in ('pending', 'verified'))
    or (p.created_by is not null and p.created_by = auth.uid())
    or public.is_park_admin();
$$;

drop policy if exists "parks_select" on public.parks;
create policy "parks_select" on public.parks
  for select using (public.can_read_park(parks));

drop policy if exists "parks_insert_own" on public.parks;
create policy "parks_insert_own" on public.parks
  for insert with check (
    auth.uid() is not null
    and created_by = auth.uid()
    and source = 'user'
    and verification_status = 'pending'
  );

drop policy if exists "parks_update_own" on public.parks;
create policy "parks_update_own" on public.parks
  for update
  using (created_by = auth.uid() or public.is_park_admin())
  with check (
    public.is_park_admin()
    or (created_by = auth.uid() and source = 'user'
        and verification_status in ('pending', 'archived'))
  );

drop policy if exists "parks_delete_own" on public.parks;
create policy "parks_delete_own" on public.parks
  for delete using (
    (created_by = auth.uid() and source = 'user') or public.is_park_admin()
  );

drop policy if exists "park_photos_select" on public.park_photos;
create policy "park_photos_select" on public.park_photos
  for select using (
    (moderation_status = 'approved' and exists (
      select 1 from public.parks p where p.id = park_id and public.can_read_park(p)
    ))
    or uploaded_by = auth.uid()
    or public.is_park_admin()
  );

drop policy if exists "park_photos_insert" on public.park_photos;
create policy "park_photos_insert" on public.park_photos
  for insert with check (
    auth.uid() is not null and uploaded_by = auth.uid()
    and moderation_status = 'pending'
    and exists (select 1 from public.parks p where p.id = park_id and public.can_read_park(p))
  );

drop policy if exists "park_photos_delete" on public.park_photos;
create policy "park_photos_delete" on public.park_photos
  for delete using (uploaded_by = auth.uid() or public.is_park_admin());

drop policy if exists "park_photos_moderate" on public.park_photos;
create policy "park_photos_moderate" on public.park_photos
  for update using (public.is_park_admin()) with check (public.is_park_admin());

drop policy if exists "park_favorites_all_own" on public.park_favorites;
create policy "park_favorites_all_own" on public.park_favorites
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "park_reports_insert" on public.park_reports;
create policy "park_reports_insert" on public.park_reports
  for insert with check (
    auth.uid() is not null and user_id = auth.uid() and status = 'open'
  );

drop policy if exists "park_reports_select" on public.park_reports;
create policy "park_reports_select" on public.park_reports
  for select using (user_id = auth.uid() or public.is_park_admin());

drop policy if exists "park_reports_moderate" on public.park_reports;
create policy "park_reports_moderate" on public.park_reports
  for update using (public.is_park_admin()) with check (public.is_park_admin());

drop policy if exists "park_admins_select_self" on public.park_admins;
create policy "park_admins_select_self" on public.park_admins
  for select using (user_id = auth.uid());

-- =====================================================================
-- RPC geospaziali (security invoker: la RLS resta applicata)
-- =====================================================================
-- Bonifica di eventuali overload obsoleti con `sport_filter text[]` (versioni
-- precedenti di queste RPC): cambiando i parametri, `create or replace` NON
-- li sostituisce ma ne crea di nuovi, rendendo la chiamata ambigua per
-- PostgREST ("could not choose the best candidate function").
drop function if exists public.parks_in_bbox(
  double precision, double precision, double precision, double precision,
  text, boolean, integer, text[]
);
drop function if exists public.parks_nearby(
  double precision, double precision, double precision,
  text, boolean, integer, text[]
);

create or replace function public.parks_in_bbox(
  min_lat double precision,
  min_lng double precision,
  max_lat double precision,
  max_lng double precision,
  access_filter    text   default null,
  lighting_filter  boolean default null,
  max_results      integer default 250
)
returns table (park public.parks, distance_m double precision)
language sql stable set search_path = public as $$
  select p, null::double precision
  from public.parks p
  -- `location` è geography: il bbox va confrontato come geography (l'operatore
  -- `geography && geometry` non esiste). st_intersects sfrutta l'indice GiST.
  where st_intersects(
          p.location,
          st_makeenvelope(min_lng, min_lat, max_lng, max_lat, 4326)::geography
        )
    and (access_filter is null or p.access_type = access_filter)
    and (lighting_filter is null or p.lighting = lighting_filter)
  order by p.verification_status = 'verified' desc, p.updated_at desc
  limit least(greatest(max_results, 1), 500);
$$;

create or replace function public.parks_nearby(
  in_lat double precision,
  in_lng double precision,
  radius_m double precision default 10000,
  access_filter    text   default null,
  lighting_filter  boolean default null,
  max_results      integer default 100
)
returns table (park public.parks, distance_m double precision)
language sql stable set search_path = public as $$
  select p,
         st_distance(p.location, st_setsrid(st_makepoint(in_lng, in_lat), 4326)::geography)
  from public.parks p
  where st_dwithin(p.location, st_setsrid(st_makepoint(in_lng, in_lat), 4326)::geography,
                   least(greatest(radius_m, 100), 300000))
    and (access_filter is null or p.access_type = access_filter)
    and (lighting_filter is null or p.lighting = lighting_filter)
  order by st_distance(p.location, st_setsrid(st_makepoint(in_lng, in_lat), 4326)::geography)
  limit least(greatest(max_results, 1), 300);
$$;

-- Catalogo GLOBALE degli sport: token distinti della colonna `sports` (testo
-- libero, separatori , ; / |) su TUTTI i luoghi leggibili (RLS applicata, è
-- security invoker). Serve a popolare i filtri con ogni sport presente nel DB,
-- non solo quelli dell'area visibile. La normalizzazione fine (accenti, spazi
-- → _) avviene lato client con lo stesso parser dei luoghi.
create or replace function public.parks_sport_catalog()
returns table (sport text)
language sql stable set search_path = public as $$
  select distinct trim(both from tok) as sport
  from public.parks p
  cross join lateral regexp_split_to_table(coalesce(p.sports, ''), '[;,/|]') as tok
  where trim(both from tok) <> '';
$$;

-- Moderazione: cambio stato di verifica (solo admin).
create or replace function public.admin_verify_park(target_park_id uuid, new_status text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_park_admin() then raise exception 'not authorized'; end if;
  if new_status not in ('pending', 'verified', 'rejected', 'archived') then
    raise exception 'invalid status %', new_status;
  end if;
  update public.parks
  set verification_status = new_status,
      last_verified_at = case when new_status = 'verified' then now() else last_verified_at end
  where id = target_park_id;
end;
$$;

-- Moderazione: unione di due record duplicati (solo admin).
create or replace function public.admin_merge_parks(keep_id uuid, drop_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_park_admin() then raise exception 'not authorized'; end if;
  if keep_id = drop_id then raise exception 'cannot merge a park into itself'; end if;
  update public.park_photos  set park_id = keep_id where park_id = drop_id;
  update public.park_reports set park_id = keep_id where park_id = drop_id;
  insert into public.park_favorites (user_id, park_id, created_at)
    select user_id, keep_id, created_at from public.park_favorites where park_id = drop_id
    on conflict do nothing;
  delete from public.park_favorites where park_id = drop_id;
  update public.parks
  set verification_status = 'archived',
      visibility = case when source = 'user' then 'private' else visibility end
  where id = drop_id;
end;
$$;

-- =====================================================================
-- Storage: bucket privato per le foto dei luoghi (servite via signed URL).
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('park-photos', 'park-photos', false, 5242880,
        array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "park_photos_storage_insert" on storage.objects;
create policy "park_photos_storage_insert" on storage.objects
  for insert with check (
    bucket_id = 'park-photos' and auth.uid() is not null
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "park_photos_storage_select" on storage.objects;
create policy "park_photos_storage_select" on storage.objects
  for select using (bucket_id = 'park-photos' and auth.uid() is not null);

drop policy if exists "park_photos_storage_delete" on storage.objects;
create policy "park_photos_storage_delete" on storage.objects
  for delete using (
    bucket_id = 'park-photos'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_park_admin())
  );
