-- =====================================================================
-- SportLands · RESET TOTALE dei luoghi sportivi
--
-- Rimuove TUTTE le tabelle, funzioni e foto dell'app. La funzione
-- helper public.touch_updated_at e l'estensione postgis restano
-- installate (innocue: la migration le ricrea comunque).
--
-- ⚠ IRREVERSIBILE: si perdono luoghi creati dagli utenti, preferiti,
--   foto caricate, segnalazioni e lista moderatori.
--   Se vuoi solo sostituire i dati importati, NON usare questo script:
--   basta il seed generato con --replace (vedi docs/PARKS.md).
--
-- DOPO questo script, in ordine:
--   1. supabase/migrations/20260728000000_sportlands_init.sql
--   2. insert into public.park_admins (user_id) values ('<uuid>');
--   3. il seed generato da scripts/importParks.ts
-- =====================================================================

begin;

-- Funzioni per prime (dipendono dal tipo riga di public.parks; il
-- cascade elimina anche le policy che le usano — le migrazioni le
-- ricreano tutte).
drop function if exists public.admin_merge_parks cascade;
drop function if exists public.admin_verify_park cascade;
drop function if exists public.parks_nearby cascade;
drop function if exists public.parks_in_bbox cascade;
drop function if exists public.can_read_park cascade;

-- Foto: i file nello storage NON spariscono col drop delle tabelle,
-- vanno svuotati esplicitamente (il bucket resta e viene riusato).
delete from storage.objects where bucket_id = 'park-photos';

-- Tabelle (cascade elimina indici, trigger, policy e vincoli collegati).
drop table if exists public.park_photos cascade;
drop table if exists public.park_favorites cascade;
drop table if exists public.park_reports cascade;
drop table if exists public.park_admins cascade;
drop table if exists public.parks cascade;

-- Per ultima: usata dalle policy storage, che il cascade elimina e la
-- migrazione ricrea.
drop function if exists public.is_park_admin cascade;

commit;
