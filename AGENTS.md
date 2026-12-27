# AGENTS.md

Instructions for AI coding agents (and humans) working in this repository.

## What this project is

A personal, local-first web tool for finding housing in the Tampere region. It
shows an interactive map with public transport lines and stops, travel-time
coverage from a chosen spot at a chosen departure time, green space, and
area-level housing prices. Listing data (Etuovi/Vuokraovi ads) is a later
extension that the design must keep possible.

Read these before changing anything:

- [INDEX.md](INDEX.md): where everything lives.
- [docs/SPEC.md](docs/SPEC.md): what the tool must do, and the architecture.
- [docs/PLAN.md](docs/PLAN.md): phased work plan with acceptance criteria.
- [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md): every external endpoint, with the date it was last verified.

## Current state

Phases 0 to 5 are done. Phase 7 (area score) is built; its acceptance checks are open. Phase 8 (stability of the ranking, ratings and notes, trips) is built and checked. Phase 9 (travel-time gradient, transfer boundaries, stop timetables) is built. Phase 10 (Finnish) and Phase 11 (services on the map) are built. Phase 12 (package without installation) is built for Windows and Linux. Phase 13 (Find places in one panel, homes edited in the table) is built. Phase 14 (walks along streets to services and nature) and Phase 15 (sports and swimming) are built. Phase 16 (bike and car to what is nearby, bike to destinations) is built, not yet released. The map shows every Nysse line
and stop, and the local trains M and R, with popups, timetables by date, highlighting and filters, the area reachable to or from a
chosen place, or two places at once, Tampere's green cover and parks, region-wide land cover, housing prices and rents, and everyday services (shops, daycares, schools, health), and sports (beaches, swimming halls, outdoor gyms, tracks). "Find places" scores residential areas by travel time, by public transport, bike or car, ways on foot, by bike or by car to green areas, forests, lakes, grocery shops and optionally other services, and price, estimated where none is published. Homes pasted from copied ads or added by hand are ranked by the same score, and can be edited, filtered, rated and noted (`src/listings/`). Times by car and bike, single trips and address search need the local engine in `routing-engine/`, which can also serve public transport, with walks along streets (see README). Run
`npm run data` once before `npm run dev`; without it the map has no transit, park or price data.

| Command | What it does |
|---|---|
| `npm install` | Install dependencies (Node.js 22.12 or newer) |
| `npm run dev` | Dev server at http://localhost:5173 |
| `npm test` | Unit tests, once (`npm run test:watch` to keep running) |
| `npm run lint` | ESLint, Prettier check and type check |
| `npm run format` | Apply Prettier (Markdown is excluded) |
| `npm run build` | Type check and production build to `dist/` |
| `npm run data` | Data pipeline: downloads changed sources and rebuilds `data/processed/` |
| `npm run engine` | Renews the local routing engine's data when timetables, streets or its settings changed, and ways along streets on foot, by bike and by car (about half an hour). Needs Docker |
| `npm run package` | Makes the package in `release/` for the system it runs on, Windows or Linux: app, routing engine and data, nothing to install. Does not need Docker (spec 6.9) |

Run `npm test` and `npm run lint` before calling a change done.

To add an overlay, write one module that exports an `Overlay`
(`src/layers/types.ts`) and register it in `src/main.ts`.

TypeScript is held at 6.0 because `typescript-eslint` does not support newer
versions yet.

## Stack (decided in the spec)

- Frontend: Vite, TypeScript, MapLibre GL JS.
- Data pipeline: TypeScript scripts under `pipeline/`, run with `tsx`.
- Tests: Vitest.
- No backend server in the first phases. The browser reads static files from
  `data/processed/` and calls the routing API directly.

Do not introduce a second language or a backend without updating the spec first.

## Working rules

1. **Spec first.** If a change alters behaviour or architecture, update
   `docs/SPEC.md` in the same change. If it completes or reshapes a plan item,
   update `docs/PLAN.md`.
2. **Keep the index current.** Add new top-level files and directories to
   `INDEX.md`.
3. **Verify endpoints before relying on them.** When you add or change an
   external data source, test it and record the URL, date and result in
   `docs/DATA_SOURCES.md`. Do not write an endpoint into code from memory.
4. **Routing stays behind the `RoutingProvider` interface** (spec section 6.2).
   UI code never calls a routing service directly.
5. **Listings stay behind the `AdReader` interface** (spec section 6.4).
   Nothing outside that module may assume where a listing came from.
6. **Downloaded and generated data is not committed.** `data/raw/`,
   `data/processed/` and `data/listings/` are git-ignored. The pipeline must be
   able to rebuild `data/processed/` from scratch.
7. **Treat downloaded archives as untrusted input.** Parse them; never execute
   anything from them. The one exception is the routing engine: a fixed version of MOTIS,
   run only when its SHA-256 matches the one in `pipeline/package/settings.ts`.

## Data and legal rules

- Do not scrape Etuovi, Vuokraovi, Oikotie or any other listing site, and do not
  add code that fetches their pages automatically. Their terms have not been
  reviewed and their `robots.txt` blocks named AI crawlers. Listing data
  enters only through the routes listed in spec section 6.4.
- Licences and usage terms are recorded in `docs/DATA_SOURCES.md`. The licence of
  the Tampere land-cover layer is unconfirmed: do not publish anything derived
  from it.
- Transitous allows only light, non-commercial use, at most 720 routing requests
  per 24 hours, and expects published open-source code beyond prototyping.
- Show attribution for every data source in the map UI.
- No API keys, tokens or personal data in the repository. Keys go in `.env.local`.
  Refer to the owner only as `aharjajarvi`; full names stay out of code, docs and
  commits.
- Be a polite API client: cache responses, debounce UI-triggered requests, and
  never loop over a public API in bulk.

## Conventions

- TypeScript strict mode. No `any` without a comment explaining why.
- Coordinates are WGS84 (EPSG:4326), ordered `[lon, lat]` in GeoJSON and in code.
  Request `srsName=EPSG:4326` from WFS services so no reprojection is needed.
- Times: store and send UTC ISO 8601; show `Europe/Helsinki` in the UI.
- Durations in seconds, distances in metres, prices in euros.
- User-facing text in English and Finnish, only in `src/strings/`: add each text to both `en.ts` and
  `fi.ts` (the type check finds missing ones). Use `locale` from `src/language.ts` for numbers and
  dates, never a fixed one. Take credits in the app from `src/attributions.ts`, not from `config.ts`.
- Commit messages: imperative mood, one logical change per commit. Commit only
  when the user asks.
