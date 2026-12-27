# Repository index

Where things live. Update this file when you add a top-level file or directory.

## Root

| Path | What it is |
|---|---|
| [README.md](README.md) | Project overview and status |
| [AGENTS.md](AGENTS.md) | Rules and conventions for AI agents and contributors |
| [CLAUDE.md](CLAUDE.md) | Imports `AGENTS.md` for Claude Code |
| [INDEX.md](INDEX.md) | This file |
| [LICENSE](LICENSE) | MIT licence for the code and documentation |
| `.gitignore`, `.gitattributes`, `.editorconfig` | Repository hygiene |
| `.env.example` | Names of the environment variables the app reads |
| `package.json`, `package-lock.json` | Dependencies and npm scripts |
| `index.html` | Page the app is mounted in |
| `vite.config.ts`, `tsconfig.json` | Build, test and TypeScript settings |
| `eslint.config.js`, `.prettierrc.json`, `.prettierignore` | Linting and formatting |
| `routing-engine/` | The local routing engine for times by car and bike and public transport: Docker Compose file and MOTIS settings. Commands in the README |
| `.claude/launch.json` | Dev server definition for Claude Code's browser preview |

## Application (`src/`)

| Path | What it holds |
|---|---|
| `src/main.ts` | Entry point; overlays are registered here |
| `src/config.ts` | Study area, default view, walking and coverage parameters, service URLs |
| `src/env.ts` | Settings that `.env.local` can override |
| `src/strings/` | All user-facing text: `en.ts` in English, `fi.ts` in Finnish, `index.ts` picks the one in use |
| `src/language.ts`, `src/languageChoice.ts` | Language in use, from the user's choice or the browser; the control to choose it |
| `src/about.ts` | "About": version, where the data is, licences |
| `src/attributions.ts` | Credits of data sources in the language in use |
| `src/dom.ts`, `src/undo.ts`, `src/sheet.ts` | Helpers for building the interface; taking back the last change; the panel's heights on phones |
| `src/geo.ts` | Shared coordinate type and distance |
| `src/map/` | Base map creation, Finnish place names, hatching pattern, popups |
| `src/layers/` | Overlay type, layer registry, layer panel |
| `src/coverage/` | Reachable area: grid computation, walks along streets, typical time over an hour, two places together, request handling, colour scale, transfer boundaries, controls |
| `src/green/` | Region-wide land cover and green share by hexagon, Tampere's green cover, parks |
| `src/prices/` | Housing prices and rents: measures, colour scale, selectors, totals, trend chart, lookup by position |
| `src/score/` | "Find places": scoring, destinations, settings kept in the browser, best areas and how steady they are, trips, overlay; `panel/` has the results, details and what matters |
| `src/listings/` | Homes the user has collected: reading copied ads, fields for editing, CSV files, storage, address search, ranking, filters, ratings and notes, list, table and markers |
| `src/services/` | Shops, daycares, schools and health services on the map: icons, switches by type, popups |
| `src/sports/` | Beaches, swimming halls, winter swimming, outdoor gyms, jogging and ski tracks on the map |
| `src/shelf.ts`, `src/switcher.ts` | Named profiles and home lists: storage, files, and the controls to switch and manage them |
| `src/csv.ts`, `src/saveFile.ts` | Reading and writing CSV, also used by the pipeline; saving a file from the browser |
| `src/quantiles.ts` | Colour classes from the spread of values, for prices and scores |
| `src/readout.ts` | Box next to the pointer, shared by travel times, prices and scores |
| `src/data.ts` | Loading of pipeline output |
| `src/urlState.ts` | Reading and writing the bookmarkable address |
| `src/time.ts` | Finnish dates and times |
| `src/origin.ts` | Chosen place and the optional second one: picking, markers, panel |
| `src/routing/` | `RoutingProvider`, `StreetProvider` (bike or car), `WalkProvider` and `TripProvider` interfaces, `MotisProvider`, `QueuedProvider`, `MotisStreetProvider`, `MotisWalkProvider`, `MotisTripProvider`, `MotisPlaceSearch`, `FixtureProvider`, and recorded responses |
| `src/transit/` | Lines and stops: loading, filtering, overlays, popups, stop timetables, controls |

## Pipeline and tests

| Path | What it holds |
|---|---|
| `pipeline/index.ts` | `npm run data`: runs every dataset's fetch and build steps |
| `pipeline/engine/` | `npm run engine`: renews the data of the local routing engine, and works out walks along streets from stops, and ways on foot, by bike and by car from homes to what is near them |
| `pipeline/package/` | `npm run package`: makes the package for Windows or Linux, whichever it runs on. Their start files and instructions are in `windows/` and `linux/`, the licences in `common/`. `clip.ts` cuts the region out of the street map |
| `pipeline/run.ts` | Fetching and building datasets, for both commands |
| `pipeline/download.ts`, `csv.ts`, `output.ts` | Download that skips unchanged files, CSV columns by name, output writer |
| `pipeline/simplify.ts` | Outline simplification |
| `pipeline/green/` | Parks: joining, naming and simplification |
| `pipeline/prices/` | Postal areas, sale prices and rents from Statistics Finland |
| `pipeline/rail/` | Local train lines and stations from the national rail feed |
| `pipeline/services/`, `osm.ts` | Services from the City of Tampere and OpenStreetMap; Overpass queries and answers |
| `pipeline/sports/` | Beaches, swimming halls, outdoor gyms and tracks from Lipas, the national register |
| `pipeline/score/`, `tiff.ts` | Residential hexagons from the Corine land-cover raster, with distances to green areas, forests, lakes and OpenStreetMap grocery shops, the green share of all hexagons, and the raster's reader |
| `pipeline/transit/` | Nysse timetable feed: inspection, conversion to GeoJSON, and departures by stop and day |
| `tests/` | Unit tests |

## Documentation (`docs/`)

| Path | What it is |
|---|---|
| [docs/SPEC.md](docs/SPEC.md) | Requirements, architecture, data model, extension points |
| [docs/PLAN.md](docs/PLAN.md) | Phases, tasks, acceptance criteria, open decisions |
| [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md) | External endpoints, what they return, when last verified |
| `docs/mockups/` | Clickable mockups of planned layouts, one file each, with made-up homes. Not kept in step with the app once built |
| `docs/images/` | Pictures used in the README and the documents. Homes in them are made up; the green cover layer must not appear (licence unconfirmed) |

## Data (`data/`)

Contents are git-ignored; only the `.gitkeep` placeholders are tracked.

| Path | What it holds |
|---|---|
| `data/raw/` | Files downloaded as-is: GTFS zips, WFS responses, statistics tables |
| `data/processed/` | Pipeline output the app loads: GeoJSON and JSON |
| `data/listings/` | Reserved for files of homes; not used yet. Exports go where the browser saves downloads |

## Routing engine data (`motis-data/`)

Git-ignored. Holds the downloaded street map in `input/`, the region cut from it for the packages in `region.osm.pbf`, MOTIS for the packages in `download/`, and a record of the last import; the imported data is in the
Docker volume `tampere-routing_data`.

## Packages (`release/`)

Git-ignored. What `npm run package` makes: a folder that runs without installation, and an archive of it.
