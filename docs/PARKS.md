# ParkMaps · Sezione Parchi di calisthenics

Mappa dei parchi di calisthenics con ricerca per area/città, parchi vicini,
scheda del parco, preferiti, aggiunta guidata, segnalazioni e moderazione.
Dati iniziali importati da OpenStreetMap (© OpenStreetMap contributors, ODbL).

## Architettura

| Livello | Implementazione | File |
| --- | --- | --- |
| MapProvider | MapLibre GL (vettoriale, globo + intro stile Google Earth) + clustering Supercluster (sostituibile) | `src/services/parks/mapProvider.ts` |
| ParkRepository | Supabase (PostgREST + RPC PostGIS), RLS lato backend | `src/services/parks/parkRepository.ts` |
| LocationService | Geolocation API, errori tipizzati, nessuna persistenza | `src/services/parks/locationService.ts` |
| Geocoding | Nominatim (default) / Google Places New (adapter opzionale) | `src/services/parks/geocoding.ts` |
| ParkImportService | Script Overpass → normalizzazione → upsert idempotente | `scripts/importParks.ts`, `src/services/parks/osmNormalizer.ts` |
| Controllo duplicati | Euristica distanza+nome, mai merge automatico | `src/services/parks/dedup.ts` |
| Moderazione | Stati `pending/verified/rejected/archived`, RPC admin | migrazione SQL + `adminVerifyPark` |

La UI (pagine `src/pages/ParksPage.tsx`, `src/pages/ParkDetailPage.tsx`,
componenti in `src/components/parks/`) parla solo con le interfacce, mai con
MapLibre/Overpass/Supabase direttamente.

### Mappa endpoint → Supabase

L'app non ha un server proprio: gli endpoint richiesti sono realizzati così.

| Endpoint concettuale | Implementazione |
| --- | --- |
| `GET /parks?bbox=…&filters=…` | RPC `parks_in_bbox` (security invoker → RLS applicata) |
| `GET /parks/nearby?lat&lng&radius` | RPC `parks_nearby` (PostGIS `ST_DWithin` + distanza) |
| `GET /parks/:id` | select su `parks` + `park_equipment` |
| `POST /parks` / `PATCH /parks/:id` | insert/update con policy RLS (solo proprietario o admin) |
| `POST/DELETE /parks/:id/favorite` | `park_favorites` (solo proprie righe) |
| `POST /parks/:id/photos` | Storage `park-photos` + riga `park_photos` in `pending` |
| `POST /parks/:id/reports` | insert su `park_reports` |
| `POST /admin/parks/:id/verify` | RPC `admin_verify_park` (solo `park_admins`) |

## Migrazioni

Eseguire nel SQL Editor di Supabase, **dopo** `supabase/schema.sql`:

1. `supabase/migrations/20260713000000_parks.sql` — abilita PostGIS; crea
   `parks`, `park_equipment`, `park_photos`, `park_favorites`, `park_reports`,
   `park_admins`; indice GIST su `location` (colonna geography generata);
   vincolo univoco `(source, external_source_type, external_source_id)`;
   policy RLS; RPC `parks_in_bbox`, `parks_nearby`, `admin_verify_park`,
   `admin_merge_parks`; bucket privato `park-photos` con policy storage.
2. `supabase/migrations/20260715000000_park_equipment_suggestions.sql` —
   proposte attrezzi: tabella `park_equipment_suggestions` (una sola
   pending per parco+attrezzo), RPC `suggest_park_equipment` (un click
   utente), `admin_review_equipment_suggestion` (conferma/rifiuto a un
   click) e `admin_add_park_equipment` (aggiunta diretta del moderatore).

Lo script è idempotente: può essere rieseguito.

Per nominare i moderatori: `insert into public.park_admins (user_id) values ('<uuid>');`

### Reset totale della sezione Parchi

`supabase/maintenance/reset_parks.sql` elimina tutte le tabelle, RPC e
foto della sezione Parchi (NON tocca `user_data` né `touch_updated_at`).
Dopo il reset: rieseguire le due migrazioni nell'ordine, reinserire i
moderatori in `park_admins`, poi eseguire il seed. Per sostituire solo i
dati importati NON serve il reset: basta il seed con `--replace`.

## Variabili d'ambiente

Frontend (`.env`, tutte opzionali tranne quelle Supabase già esistenti):

| Variabile | Default | Uso |
| --- | --- | --- |
| `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` | — | già usate dall'app; senza di esse la sezione Parchi mostra un avviso |
| `VITE_PARKS_MAP_STYLE_URL` | `https://tiles.openfreemap.org/styles/liberty` | stile vettoriale MapLibre della mappa (nessuna API key richiesta) |
| `VITE_PARKS_TILE_URL` | — | fallback raster `{z}/{x}/{y}`: se impostata sostituisce lo stile vettoriale |
| `VITE_PARKS_DEFAULT_LAT` / `VITE_PARKS_DEFAULT_LNG` | `45.4642` / `9.19` (Milano) | centro mappa di default al primo avvio |
| `VITE_GOOGLE_PLACES_ENABLED` | `false` | feature flag adapter Google Places (New) per il geocoding |
| `VITE_GOOGLE_PLACES_API_KEY` | — | richiesta solo se il flag è `true` |

Script di import (solo ambiente amministratore, **mai** nel client):

| Variabile | Uso |
| --- | --- |
| `SUPABASE_URL` (o `VITE_SUPABASE_URL`) | URL del progetto |
| `SUPABASE_SERVICE_ROLE_KEY` | service role key (bypassa la RLS: tenere segreta) |
| `OVERPASS_URL` | endpoint Overpass alternativo (default `overpass-api.de`) |

Nota Google: l'adapter usa Places API (New) con field mask minimale, non
persiste dati Google (solo l'eventuale Place ID come riferimento) e i
risultati servono unicamente a centrare la mappa OSM. Verificare i ToS
applicabili nel SEE prima di abilitarlo.

## Import OpenStreetMap

### Base dati iniziale (consigliato): seed SQL

Genera un file SQL con i parchi reali di un'area e incollalo nel SQL Editor
di Supabase. Non servono chiavi segrete (lo script non tocca il database):

```bash
# tutta Italia (~10-20 min di query Overpass, sii paziente)
npm run import:parks -- --preset italia --seed-sql supabase/seed/parks_italia.sql

# oppure una singola città / bbox custom
npm run import:parks -- --preset milano --seed-sql supabase/seed/parks_milano.sql
npm run import:parks -- --bbox 45.35,9.02,45.57,9.32 --seed-sql out.sql
```

Preset disponibili: `italia`, `milano`, `roma`, `torino`, `napoli`,
`bologna`, `firenze`. Poi: Supabase → SQL Editor → incolla il file → Run
(richiede la migrazione già eseguita). Il seed è idempotente: rieseguirlo
aggiorna i record senza creare duplicati.

Su Windows/PowerShell npm può rimuovere i flag `--xxx` dopo `--`: lo
script accetta quindi anche la forma posizionale (preset o bbox + file
`.sql`/`.json`, riconosciuti dal formato):

```powershell
npm run import:parks -- italia supabase/seed/parks_italia.sql
# equivalente diretto, senza npm in mezzo:
npx tsx scripts/importParks.ts --preset italia --seed-sql supabase/seed/parks_italia.sql
```

**Ripresa dopo errori**: i server Overpass pubblici sono spesso
sovraccarichi (429/504). Ogni tile scaricata viene salvata in
`.overpass-cache/` (ignorata da git, personalizzabile con `--cache-dir`);
una tile che fallisce non interrompe il run, viene elencata alla fine.
Rilancia **lo stesso comando** finché non restano tile mancanti: quelle
in cache non vengono riscaricate. Il seed generato con tile mancanti è
comunque valido (parziale) e rigenerabile completo in seguito. Per
ripartire da zero, cancella la cartella della cache.

Se non puoi raggiungere Overpass dallo script, scarica il JSON a mano
(anche dal browser via overpass-turbo.eu, formato "raw data") e genera il
seed offline con `--from-json file.json --seed-sql out.sql`.

### Import da CSV di luoghi

Lo script accetta anche un CSV con header
`Name,Latitude,Longitude,Access,Type,Address,City,Province,Region,PostalCode,PhotoRef,PhotosCount,Status,MapsLink,Source`
(vedi `src/services/parks/placesCsv.ts`):

```bash
# seed che AGGIUNGE/aggiorna i luoghi del CSV
npm run import:parks -- --from-csv luoghi.csv --seed-sql supabase/seed/parks_csv.sql

# seed che RISCRIVE la base dati: elimina i parchi importati assenti dal
# CSV (quelli creati dagli utenti restano sempre)
npm run import:parks -- --from-csv luoghi.csv --seed-sql supabase/seed/parks_csv.sql --replace
```

Per dataset grandi il SQL Editor di Supabase rifiuta un file unico:
`--split [n]` genera più file `.partNN.sql` da `n` parchi l'uno (default
1000, ~0,5 MB a file), ognuno una transazione autonoma da incollare
**nell'ordine indicato**:

```bash
npm run import:parks -- --from-csv luoghi.csv --seed-sql supabase/seed/parks_csv.sql --replace --split
```

Con `--replace` la rimozione dei vecchi parchi importati avviene
nell'**ultima parte** (confronto su `last_synced_at`: tutte le parti
scrivono lo stesso timestamp, ciò che resta più vecchio è un import
precedente): eseguirla solo dopo tutte le altre. Se una parte fallisce a
metà, si riparte da quella (rieseguirle è idempotente).

- Le righe con `Status` diverso da `OPERATIONAL` vengono scartate.
- `Name` mancante o sotto i 2 caratteri (vincolo DB, es. `"."`): la riga
  NON viene scartata — riceve il placeholder `Calisthenics Park <città>`
  ed entra come `pending` (visibile in app, da verificare).
- `source='google'`, `external_source_type='place'`; l'ID stabile è il
  place ID estratto da `PhotoRef`, altrimenti il `cid` del `MapsLink`,
  altrimenti le coordinate.
- Province/Region/PostalCode/MapsLink finiscono in `external_tags`;
  `PhotoRef` e `PhotosCount` vengono RIMOSSI automaticamente (il
  riferimento serve solo a estrarre il place ID): al posto delle foto
  l'app mostra un placeholder illustrativo — indoor (palestra) o outdoor
  (parco calistenico) in base alla colonna `Type` (`src/placeholders/`).
- Il CSV non descrive gli attrezzi: si aggiungono dall'app (proposta
  utente + conferma moderatore, o aggiunta diretta del moderatore) e i
  re-import NON li cancellano.
- ⚠ Se il CSV proviene da Google Places: memorizzare quei dati e
  mostrarli su una mappa non-Google non è consentito dai ToS di Google
  Maps Platform. Valuta il rischio prima di eseguire il seed.

### Proposte attrezzi (utenti + moderatori)

Nella scheda parco la sezione Attrezzi mostra chip tratteggiati con gli
attrezzi mancanti: un click li propone (stato `pending`, chip ambra).
I moderatori (`park_admins`) vedono ✓/✗ su ogni proposta e possono
aggiungere un attrezzo direttamente con un click sugli stessi chip.
Tutte le scritture passano da RPC `security definer` con controllo del
ruolo; una sola proposta pending per (parco, attrezzo).

### Import diretto nel database (sincronizzazioni successive)

```bash
# anteprima senza scrivere nulla
npm run import:parks -- --bbox 45.35,9.02,45.57,9.32 --dry-run

# import/sincronizzazione reale (es. area di Milano)
SUPABASE_URL=https://xxx.supabase.co \
SUPABASE_SERVICE_ROLE_KEY=... \
npm run import:parks -- --bbox 45.35,9.02,45.57,9.32
```

- Interroga Overpass per `leisure=fitness_station`, `sport~calisthenics`
  (regex: cattura anche i multivalore come `fitness;calisthenics`) e
  `leisure=pitch + sport~fitness`; aree grandi vengono spezzate in tile
  da 2°, con pausa e retry/backoff su 429/504.
- Ogni record salva `source='openstreetmap'`, tipo e id OSM, tag originali
  utili (`external_tags`) e `last_synced_at`.
- L'upsert sulla chiave `(source, external_source_type, external_source_id)`
  rende la sincronizzazione incrementale e senza duplicati; gli attrezzi
  vengono riallineati a ogni run.
- I parchi importati sono `public` + `verified`; quelli creati dagli utenti
  nascono `pending` e possono essere `private`.

## Test e verifica

```bash
npm test        # vitest: geo, normalizzatore OSM, controllo duplicati (29 test)
npm run build   # tsc -b && vite build
```

`npm run lint` era già non funzionante prima di questa feature (ESLint ≥9
senza `eslint.config.js` nel repo).

### Testare la localizzazione

1. Servire l'app su `https://` o `http://localhost` (la Geolocation API non
   funziona su origini non sicure).
2. In Chrome DevTools → ⋮ → More tools → **Sensors** si può impostare una
   posizione fittizia (es. Milano `45.4642, 9.19`) e provare:
   - pulsante mirino → mappa centrata + pallino blu + parchi vicini;
   - permesso negato (icona lucchetto → Location → Block) → toast con invito
     alla ricerca manuale, la mappa resta sull'ultima area usata;
   - GPS non disponibile → messaggio "posizione non disponibile".
3. Il raggio dei "parchi vicini" parte da 10 km e si estende in automatico
   (20 → 50 → 100 km) finché non ci sono risultati; il badge in vista elenco
   indica il raggio effettivo.
4. L'intro a globo (prima apertura della sessione) chiede la posizione e
   atterra lì; permesso negato o lento (>~5 s) → atterra sull'ultima area
   salvata senza avvisi. Le aperture successive partono direttamente
   dall'ultima area.

Privacy: la posizione non viene mai salvata (né in localStorage né nel DB);
si persiste solo l'ultima **area della mappa** (centro/zoom). Le foto vengono
ricodificate lato client (canvas): ridimensionate, compresse, con thumbnail e
senza metadati EXIF/GPS.

## Limiti noti

- Le RPC restituiscono al massimo 250–500 risultati per bbox (pensato per
  l'uso con clustering; a zoom mondo il set è troncato, non paginato a cursore).
- La "proposta di modifica" per chi non è proprietario passa dal flusso di
  segnalazione (`park_reports`); non esiste ancora un diff di modifica
  strutturato in attesa di approvazione.
- L'interfaccia admin (verify/merge/moderazione foto) è disponibile solo via
  RPC/SQL, senza UI dedicata.
- La moderazione foto è manuale (`park_photos.moderation_status`); non c'è
  scansione automatica dei contenuti.
- Il geocoding Nominatim è limitato a richieste esplicite (submit) per
  rispettarne la usage policy (max 1 req/s, no autocomplete).
- `admin_merge_parks` archivia il duplicato invece di eliminarlo (recupero
  possibile), ma non riassegna lo storico `created_by`.

## Sviluppi futuri possibili

- UI di moderazione per admin (coda segnalazioni, merge guidato, foto).
- Proposte di modifica strutturate con revisione (edit suggestions).
- Sincronizzazione OSM pianificata (cron/Edge Function) invece che manuale.
- Check-in/allenamenti collegati a un parco e statistiche d'uso.
- Ricerca full-text sui nomi e filtro per città nella vista elenco.
- Paginazione a cursore per aree molto dense.
