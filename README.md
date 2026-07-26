# ParkMaps

Web app responsive per trovare, aggiungere e verificare **i luoghi dove fare sport**: mappa community di aree attrezzate (oggi parchi calisthenics e palestre; in futuro tutti i luoghi sportivi, filtrabili per tipo di sport).

Nata come sezione "Parchi" di FitTracker, ora scorporata in app autonoma.

Stack: **React 18 · TypeScript · Vite · Tailwind CSS · React Router · React Query · Zustand · Framer Motion · MapLibre GL · Supercluster · Lucide · Supabase**.

## Avvio rapido

```bash
npm install
npm run dev
```

Build di produzione:

```bash
npm run build
npm run preview
```

Test:

```bash
npm test
```

## Funzionalità

- **Mappa** (MapLibre GL + clustering Supercluster): luoghi vicini, ricerca per città/indirizzo (geocoding), "cerca in questa zona", geolocalizzazione.
- **Elenco** con distanza, badge di verifica e filtri (attrezzi, superficie, illuminazione, accesso, preferiti).
- **Dettaglio luogo**: attrezzatura, superficie, orari, foto (con moderazione), origine del dato, navigazione, preferiti.
- **Contributi community**: wizard per aggiungere un luogo (con rilevamento duplicati), proposta modifiche/attrezzi, segnalazioni; tutto passa da una coda di verifica.
- **Import dati**: `npm run import:parks` (`scripts/importParks.ts`) importa luoghi da OpenStreetMap (Overpass) e CSV, con normalizzazione, dedup e generazione seed SQL (`supabase/seed/`).
- **Account**: registrazione/login via Supabase Auth, account demo.
- **Impostazioni**: tema chiaro/scuro, lingua IT/EN, scorciatoie da tastiera.
- **PWA** installabile (manifest + service worker), gestione safe-area iOS, bottom nav mobile.

## Supabase (backend)

Supabase è l'unico backend: autenticazione e database dei luoghi. Le variabili `.env` sono obbligatorie.

1. Crea un progetto su [supabase.com](https://supabase.com).
2. Nel **SQL Editor** esegui le migrazioni in ordine:
   - [`supabase/migrations/20260713000000_parks.sql`](supabase/migrations/20260713000000_parks.sql)
   - [`supabase/migrations/20260715000000_park_equipment_suggestions.sql`](supabase/migrations/20260715000000_park_equipment_suggestions.sql)
3. (Facoltativo) Popola il database con i seed in [`supabase/seed/`](supabase/seed/) o con `npm run import:parks`.
4. **Authentication → Providers → Email**: per il flusso password immediato disattiva *"Confirm email"* (oppure conferma l'email prima di accedere).
5. Copia i valori da **Project Settings → API** in `.env`:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
6. Riavvia `npm run dev`.

> Errore 429 su `/auth/v1/signup`: è il rate limit email di Supabase. Disattiva "Confirm email" o configura un SMTP personalizzato.

Documentazione completa della sezione luoghi: [`docs/PARKS.md`](docs/PARKS.md).

## Architettura

```
src/
├── components/
│   ├── parks/     mappa, ricerca, filtri, wizard, dettaglio
│   └── ui/        primitive riutilizzabili (Button, Card, sheet, toast…)
├── layouts/       AppLayout, Sidebar, Topbar, BottomNav
├── pages/         ParksPage (mappa), ParkDetailPage, SettingsPage, AuthPage
├── hooks/         useParks (React Query), traduzione, tema, shortcut
├── store/         Zustand (parchi, auth, ui, toast)
├── services/
│   ├── parks/     repository Supabase, geocoding, dedup, normalizzatori OSM/CSV
│   ├── auth.ts    Supabase Auth
│   └── supabase.ts client
├── types/         tipi di dominio (parks.ts)
├── context/       dizionari i18n IT/EN
├── utils/         geo, costanti dei luoghi, cn
└── router/        rotte (/parks, /parks/:id, /settings)
```

## Roadmap

- Generalizzare i "parchi" a **luoghi sportivi di ogni tipo** (campi, piscine, skatepark, muri di arrampicata…).
- **Filtro per tipo di sport** su mappa ed elenco.
