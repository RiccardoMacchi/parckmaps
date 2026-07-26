-- =====================================================================
-- ParkMaps · Sport praticabili nei luoghi — colonna + filtro geospaziale.
-- I "parchi" diventano luoghi sportivi generici, filtrabili per sport.
-- Esegui nel SQL Editor dopo 20260713000000_parks.sql. Idempotente.
-- =====================================================================

-- ------------------------- parks.sport_types -------------------------
-- Elenco degli sport praticabili nel luogo. I dati storici (parchi
-- calisthenics/palestre importati) partono da 'calisthenics'.
alter table public.parks
  add column if not exists sport_types text[] not null default array['calisthenics']::text[];

-- Solo valori dell'enum applicativo, almeno uno.
do $$ begin
  alter table public.parks
    add constraint parks_sport_types_valid check (
      cardinality(sport_types) >= 1
      and sport_types <@ array[
        'calisthenics', 'gym', 'running', 'cycling', 'swimming', 'football',
        'basketball', 'tennis', 'climbing', 'yoga', 'hiking', 'other'
      ]::text[]
    );
exception when duplicate_object then null;
end $$;

-- Indice GIN per il filtro di overlap (&&) sugli array di sport.
create index if not exists parks_sport_types_gix on public.parks using gin (sport_types);

-- Backfill: le palestre importate da OSM diventano sport 'gym'.
update public.parks
set sport_types = array['gym']::text[]
where sport_types = array['calisthenics']::text[]
  and external_tags ->> 'category' ~* 'fitness_center|gym';

-- =====================================================================
-- RPC geospaziali aggiornate: aggiunto il filtro sport (overlap &&).
-- Firma estesa in coda per non rompere eventuali chiamate esistenti.
-- =====================================================================

create or replace function public.parks_in_bbox(
  min_lat double precision,
  min_lng double precision,
  max_lat double precision,
  max_lng double precision,
  equipment_filter text[] default null,
  access_filter    text   default null,
  lighting_filter  boolean default null,
  max_results      integer default 250,
  sport_filter     text[] default null
)
returns table (
  park public.parks,
  equipment_types text[],
  distance_m double precision
)
language sql stable set search_path = public as $$
  select p,
         coalesce(array_agg(e.equipment_type) filter (where e.equipment_type is not null), '{}'),
         null::double precision
  from public.parks p
  left join public.park_equipment e on e.park_id = p.id
  where p.location && st_makeenvelope(min_lng, min_lat, max_lng, max_lat, 4326)
    and (access_filter is null or p.access_type = access_filter)
    and (lighting_filter is null or p.lighting = lighting_filter)
    and (sport_filter is null or p.sport_types && sport_filter)
  group by p.id
  having equipment_filter is null
      or equipment_filter <@ coalesce(
           array_agg(e.equipment_type) filter (where e.equipment_type is not null), '{}')
  order by p.verification_status = 'verified' desc, p.updated_at desc
  limit least(greatest(max_results, 1), 500);
$$;

create or replace function public.parks_nearby(
  in_lat double precision,
  in_lng double precision,
  radius_m double precision default 10000,
  equipment_filter text[] default null,
  access_filter    text   default null,
  lighting_filter  boolean default null,
  max_results      integer default 100,
  sport_filter     text[] default null
)
returns table (
  park public.parks,
  equipment_types text[],
  distance_m double precision
)
language sql stable set search_path = public as $$
  select p,
         coalesce(array_agg(e.equipment_type) filter (where e.equipment_type is not null), '{}'),
         st_distance(p.location,
                     st_setsrid(st_makepoint(in_lng, in_lat), 4326)::geography)
  from public.parks p
  left join public.park_equipment e on e.park_id = p.id
  where st_dwithin(p.location,
                   st_setsrid(st_makepoint(in_lng, in_lat), 4326)::geography,
                   least(greatest(radius_m, 100), 300000))
    and (access_filter is null or p.access_type = access_filter)
    and (lighting_filter is null or p.lighting = lighting_filter)
    and (sport_filter is null or p.sport_types && sport_filter)
  group by p.id
  having equipment_filter is null
      or equipment_filter <@ coalesce(
           array_agg(e.equipment_type) filter (where e.equipment_type is not null), '{}')
  order by st_distance(p.location,
                       st_setsrid(st_makepoint(in_lng, in_lat), 4326)::geography)
  limit least(greatest(max_results, 1), 300);
$$;
