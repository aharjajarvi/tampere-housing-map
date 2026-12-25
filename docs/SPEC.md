# Specification

Status: draft 1, 25 December 2026. Phases 0 to 3 are implemented, except for the optional FR-4.4.

## 1. Purpose

Help one person decide where to live in the Tampere region by showing, on a
single interactive map, how well each area is served by public transport, how
green it is, and what housing costs there. Later, show individual housing ads on
the same map.

## 2. Scope

**In scope (public data, Phases 0 to 5)**

- Base map of the Tampere region.
- All Nysse bus and tram lines with their stops; local trains where the data allows.
- Travel-time coverage from a selected spot by public transport and walking, with
  selectable travel time and departure date and time.
- Green space overlay.
- Area-level sale price and rent overlay.

**Later (Phase 6), designed for now**

- Housing ads as map markers, each annotated with travel time, green space and
  area price. See section 6.4 for how ads may enter the tool.

**Out of scope**

- Car and bicycle travel times.
- Automated scraping of listing sites.
- Multi-user features, accounts, public hosting.
- Mobile-first layout. The tool must be usable on a phone browser but is designed
  for a desktop screen.

## 3. Context

- Single user, running the tool locally on Windows 11 in a desktop browser.
- Installed and available: Node.js 22, npm 10, git, Docker, WSL.
- Study area: the municipalities that have Nysse stops (Tampere, Kangasala,
  Lempäälä, Nokia, Orivesi, Pirkkala, Vesilahti, Ylöjärvi, plus the fringe
  municipalities Hämeenkyrö, Kuhmoinen and Valkeakoski). The list lives in one
  configuration file so it can be narrowed.

## 4. Functional requirements

Priority: **M** must, **S** should, **C** could.

### 4.1 Map (FR-1)

| ID | Pri | Requirement |
|---|---|---|
| FR-1.1 | M | Pan and zoom vector base map, initially centred on Tampere Keskustori. |
| FR-1.2 | M | Layer panel to switch each overlay on and off and set its opacity. |
| FR-1.3 | M | Attribution for the base map and every visible data layer. |
| FR-1.4 | S | Map position, visible layers, origin, time and departure are kept in the URL so a view can be bookmarked. |
| FR-1.5 | C | Address search to move the map or set the origin. |

### 4.2 Transit network (FR-2)

| ID | Pri | Requirement |
|---|---|---|
| FR-2.1 | M | Draw every line in the current Nysse timetable feed, and the local trains M and R, coloured by mode (tram, bus, train). |
| FR-2.2 | M | Draw every stop; stops appear from a zoom level where they do not clutter the map. |
| FR-2.3 | M | Selecting a stop shows its name, code, fare zone and the lines that serve it. |
| FR-2.4 | M | Selecting a line highlights its route and stops and dims the rest. |
| FR-2.5 | S | Filter lines by mode and by a list of line numbers. |
| FR-2.6 | S | Show the validity period of the loaded timetable feed. |
| FR-2.7 | C | Per-stop service level: departures per hour in a chosen time band (day, evening, night, weekend). |

### 4.3 Travel-time coverage (FR-3)

| ID | Pri | Requirement |
|---|---|---|
| FR-3.1 | M | The user sets an origin by clicking the map. |
| FR-3.2 | M | The user picks a maximum travel time from 5 to 60 minutes in 5-minute steps. |
| FR-3.3 | M | The user picks a departure date and time. Any time of day is allowed, including night. Dates are limited to the feed's validity period. |
| FR-3.4 | M | The map shades the area reachable within the chosen time by public transport plus walking, including the area reachable by walking alone. |
| FR-3.5 | M | Changing the travel time re-shades the map without a new routing request. |
| FR-3.6 | S | Coverage can be shown as graduated bands (for example 15, 30, 45 minutes) rather than one area. |
| FR-3.7 | S | "Arrive by" mode: the area from which the selected spot can be reached by the chosen time. |
| FR-3.8 | S | Departure-window mode: coverage based on several departures across a window, so a single lucky or unlucky minute does not distort the picture. |
| FR-3.9 | S | Hovering a location shows its travel time and number of transfers. |
| FR-3.10 | C | Two origins at once (for example two workplaces), showing the area that satisfies both. |

### 4.4 Green space (FR-4)

| ID | Pri | Requirement |
|---|---|---|
| FR-4.1 | M | Overlay showing green space inside the City of Tampere. |
| FR-4.2 | S | Green space for the rest of the study area from a region-wide source. |
| FR-4.3 | S | Named parks and recreation areas are identifiable by click. |
| FR-4.4 | C | A green-share figure per area or per hex cell (share of surface that is vegetated). |

### 4.5 Prices (FR-5)

| ID | Pri | Requirement |
|---|---|---|
| FR-5.1 | M | Choropleth of sale price per square metre by postal code area. |
| FR-5.2 | M | Selector for dwelling type (one-room, two-room, three-room-plus flats, terraced houses) and year. |
| FR-5.3 | M | Areas with suppressed or missing values are drawn as "no data", not as zero. The number of sales behind each value is visible. |
| FR-5.4 | S | Rent per square metre, at the best granularity that is available (see section 9). |
| FR-5.5 | C | Price trend for a selected area as a small chart. |
| FR-5.6 | S | With a dwelling size in m², show the total sale price or monthly rent it gives in each area. |

### 4.6 Listings (FR-6, Phase 6)

| ID | Pri | Requirement |
|---|---|---|
| FR-6.1 | M | A listing is a map marker with price, size, rooms, type and a link to the original ad. |
| FR-6.2 | M | The user can add a listing by hand from an address or a pasted link plus details. |
| FR-6.3 | S | Listings can be imported from a file. |
| FR-6.4 | S | Each listing shows its travel time to the current origin and its area price. |
| FR-6.5 | S | Filter listings by price, size and by being inside the current coverage area. |
| FR-6.6 | C | Further sources (alert emails, a licensed feed) plug in without changes outside the listings module. |

## 5. Non-functional requirements

- **Local-first.** Runs with `npm run dev`. No account, no server to deploy.
- **Responsiveness.** Slider changes re-shade within 100 ms. A new origin or
  departure shows coverage within 3 s on a normal connection.
- **Reproducible data.** One command rebuilds `data/processed/` from public sources.
- **Polite client.** Routing requests are debounced, cached per origin and
  departure, and cancelled when superseded.
- **Replaceable services.** Routing engine, base map and listing sources can each
  be swapped by changing one module or one environment variable.
- **No secrets in the repository.**

## 6. Architecture

### 6.1 Overview

```
Public sources                 Build time                   Run time (browser)
--------------                 ----------                   ------------------
Nysse GTFS zip        ->  pipeline/ (TypeScript)  ->  data/processed/*.geojson|json
Tampere WFS           ->                                        |
Statistics Finland    ->                                        v
                                                      MapLibre GL JS map + layer registry
Tampere WMS (green raster tiles) ----------------------------->  |
Syke WMS (Corine land cover tiles) --------------------------->  |
OpenFreeMap (base map tiles) --------------------------------->  |
MOTIS-compatible routing API  <--- RoutingProvider ------------  |
                                                      IndexedDB (listings, Phase 6)
```

There is no backend in Phases 0 to 4. Phase 5 adds a local routing engine in
Docker, which the browser calls through the same `RoutingProvider` interface.

### 6.2 Routing: `RoutingProvider`

All routing goes through one interface so the engine can change without touching
the UI.

```ts
type LonLat = [lon: number, lat: number];

interface ReachQuery {
  origin: LonLat;
  time: Date;            // departure, or arrival when arriveBy is true
  maxMinutes: number;    // upper bound requested from the engine
  arriveBy?: boolean;
}

interface ReachedStop {
  id: string;
  name: string;
  position: LonLat;
  durationSec: number;   // origin to stop, including the first walk
  transfers: number | null; // null when reached by walking only
}

interface RoutingProvider {
  readonly id: string;
  readonly attribution: string;
  reachableStops(query: ReachQuery, signal?: AbortSignal): Promise<ReachedStop[]>;
}
```

Implementations:

1. `MotisProvider`: calls `GET {base}/api/v6/one-to-all` (MOTIS 2.9 or newer),
   with realtime data off so that results follow the timetable. It refuses travel
   times above the configured maximum, because the hosted server does not. The
   base URL comes from `VITE_ROUTING_BASE_URL`. Pointing it at the community
   Transitous instance is the prototype setup; pointing it at a local MOTIS server
   is the Phase 5 setup. The same class serves both.
2. `FixtureProvider`: returns a recorded response, for tests and offline work. It
   ignores the origin and time.

Observed response shape (25 Dec 2026): `{ one, all: [{ place, duration, k }] }`,
where `duration` is in whole minutes and `k` is the number of connections used (0
for walking only, otherwise transfers are `k - 1`). The
provider converts to the project's units (seconds, `[lon, lat]`; see the
conventions in `AGENTS.md`).

A date outside the engine's timetable is not an error: only stops within walking
distance come back. The UI must therefore limit dates itself (FR-3.3).

### 6.3 Coverage computation

The origin is set by clicking a spot with no line or stop under it, with "Choose
this stop" in a stop's popup, or by dragging the marker anywhere. A click that
closes a popup does not move the origin.

Done in the browser, from the provider's stop list.

1. Request reachable stops once per origin and departure, with `maxMinutes` set
   to the slider maximum (60).
2. Cover the area around the origin and the reached stops with H3 hexagon cells
   (resolution 9 to start; tune in Phase 2).
3. For each cell centre, travel time is the minimum of:
   - walking directly from the origin, and
   - for each reached stop within walking range, the stop's duration plus the
     walk from that stop to the cell.
4. Walking time is straight-line distance times a detour factor of 1.3, at
   1.4 m/s. The walk after the last stop is capped at 15 minutes.
5. Cells whose time is at or below the selected limit are shaded. Each cell keeps
   its time, so the slider (FR-3.5) and bands (FR-3.6) need no new request.

Lakes are kept unshaded by layer order: the base map's water is moved above its
land cover, and the shading is drawn just below the water. Shading therefore ends
at the shoreline rather than at cell edges. Cells in water still carry a time, so
anything that reads times by position must check for water itself. With a base map
that lacks these layers (`baseMap` in `src/config.ts`), lakes would be shaded.

Requests: changes within 300 ms are merged, a superseded request is cancelled, and
the last 30 results are kept in memory by origin and departure. A request that
fails or takes over 15 s shows an error with a retry button. Shading for the
previous departure is removed as soon as a new one starts loading.

With "arrive by", the engine searches backwards and the same sums give the time
from each cell to the origin.

Bands are 15 minutes wide and coloured from dark (near) to light; they can be
turned off to show one area. The hover read-out gives the time to the cell under
the pointer, rounded up to minutes, with the number of transfers. It covers the
full 60 minutes whatever the slider says, and is hidden over water.

`addCoverage` returns `travelTimeAt(position)`, for annotating listings.

Departure dates run from today to the end of the loaded feed; the default is 08:00
on the next weekday.

The parameters in steps 2 and 4 live in one configuration module.

Departure-window mode (FR-3.8) repeats step 1 for several departures and takes
the median time per cell. It needs a self-hosted engine, because it multiplies
the request count.

### 6.4 Listings: `ListingSource`

Listings are the extension point that must stay open. Nothing outside
`src/listings/` may depend on where a listing came from.

```ts
interface Listing {
  id: string;              // stable within the tool
  source: string;          // id of the ListingSource that produced it
  sourceRef?: string;      // the source's own identifier, if any
  url?: string;            // link to the original ad
  kind: 'sale' | 'rent';
  address: string;
  position: LonLat | null; // null until geocoded
  priceEur: number | null; // sale price, or rent per month
  areaM2: number | null;
  rooms: number | null;
  housingType?: 'flat' | 'terraced' | 'semi-detached' | 'detached' | 'other';
  buildYear?: number;
  firstSeen: string;       // ISO date
  lastSeen: string;        // ISO date
  notes?: string;
}

interface ListingSource {
  readonly id: string;
  readonly label: string;
  load(): Promise<Listing[]>;
}
```

Permitted ways for listing data to enter:

1. **Manual entry** by the user (FR-6.2).
2. **File import** of JSON or CSV the user has prepared (FR-6.3).
3. **The user's own alert emails**, parsed from files the user exports.
4. **A licensed feed or API**, if a listing site grants access.

Automated fetching of listing-site pages is not permitted (see `AGENTS.md`).

Storage: listings are kept in the browser's IndexedDB, with JSON export and
import; exported files go in `data/listings/`. If this proves too limiting, a
small local backend may be added in Phase 6, with a spec update first.

Geocoding (address to position) sits behind its own small interface. The service
is chosen in Phase 6.

What earlier phases must do to keep this possible:

- The layer registry (6.6) accepts point layers with popups and filters.
- Coverage exposes `travelTimeAt(position)`, so any point can be annotated.
- The price layer exposes `priceAt(position)`: the postal area, and the newest
  published sale price, current rent and archived rent of each dwelling type, each
  with its period and count.

### 6.5 Data pipeline

TypeScript scripts under `pipeline/`, one per dataset, each with two steps:
`fetch` (download to `data/raw/`, skipped when the remote file is unchanged, or for
seven days if the server cannot tell) and
`build` (write `data/processed/`). A top-level command runs all of them.

Rules: coordinates leave the pipeline as WGS84; every output is listed in
`data/processed/manifest.json` with its source URL, fetch time, and attribution.

### 6.6 Layer registry

Each overlay is a module that registers itself with: id, label, attribution,
MapLibre sources and layers, an optional legend, an optional click handler, and an
optional base map layer to be drawn below.
Panel opacity multiplies the layer's own opacity, so that property must be a
number or an expression that does not use `zoom`.
The layer panel is generated from the registry. Adding an overlay, including
listings later, means adding one module.

Overlays are drawn in registration order: region-wide land cover, green cover,
housing prices, parks, reachable area, lines, stops. A click goes to the topmost clickable overlay only. Area overlays are drawn
below the base map's water, roads and labels.

The green cover is requested only from map zoom 12, because the city's server needs
half a minute or more per tile when zoomed further out. All green overlays start
switched off.

The region-wide land cover comes as finished pictures with every class drawn. The
browser recolours each tile: forest, recreation, open nature and farmland get the
app's colours, and all other classes become transparent (`src/green/recolor.ts`).

Housing prices are one overlay with selectors for the measure (sale price, current
rent, archived rent), dwelling type and period. The selectors sit with the legend,
so they show only while the layer is on. Colour limits split the newest prices of
the chosen measure and dwelling type into classes with about as many areas each, so
that differences stand out also where prices are close (`src/prices/scale.ts`). A
colour therefore means the same in every period, but not across dwelling types or
measures; the legend gives the limits. Areas without a
price are hatched. Price areas cover the whole map and clicks choose a place, so
details appear on hover instead: the area, its price, and the number of sales or
tenancies; withheld prices are told apart from missing ones. The hover box
(`src/readout.ts`) is shared with travel times.

Below the legend, a small chart shows the price history of the area around the chosen
place, for the measure and dwelling type in view. Periods without a price are gaps.
Its axis fits the prices and does not start at zero. The same values can be opened as
a table.

With a size entered, the hover box and the chart also give a total: the average price
per m² times the size, rounded to 1,000 € for sales and 10 € for monthly rents. The
size does not change the colours.

Transit registers two overlays, lines and stops, which include trains and stations. Filtering and highlighting
(FR-2.3 to FR-2.5) are computed in `src/transit/view.ts` and handed to the map as
new source data, so the registry needs no notion of either. Where several lines
share the clicked street, a popup asks which one to highlight.

Bookmarks (FR-1.4): the map view, chosen place, travel-time limit, date and time,
direction, bands and visible layers are kept after `#` in the address, which
browsers do not send to servers. Malformed parts are ignored, and a date that is
no longer available falls back to the default. Transit filters, price selections,
the dwelling size and layer opacity are not kept. See `src/urlState.ts`.

`data/processed/` is Vite's public directory: its files are served at the site
root and copied into production builds.

## 7. Processed data files

| File | Content |
|---|---|
| `manifest.json` | Datasets present, with their files, source, fetch time and attribution |
| `transit/lines.geojson` | One feature per line, direction and shape: `routeId`, `shortName`, `longName`, `mode`, `color` (the feed's own; the map colours by mode) |
| `transit/stops.geojson` | One point per stop: `stopId`, `code`, `name`, `zone`, `modes`, `lines` (`routeId` of every line that calls there on any day in the feed) |
| `transit/train-lines.geojson` | Tracks of the local trains, cut at the edge of the study area; same properties as `lines.geojson`, with one `routeId` per letter |
| `transit/stations.geojson` | Stations where those trains stop; same properties as `stops.geojson`, with `zone` null |
| `transit/meta.json` | `validFrom` and `validTo` (first and last date with departures), `feedTimestamp` |
| `prices/postal-areas.geojson` | Postal code polygons for the study area: `postalCode`, `name`, `municipality` |
| `prices/sale.json` | Price per m² and sale count by postal code, dwelling type and year. Suppressed prices are null, with the count kept when known |
| `prices/rent.json` | Monthly rent per m² and number of tenancies by area, dwelling size and quarter, without subsidised rents: `current` for the three parts of Tampere, with `areaOf` listing their postal codes, and `archived` by postal code. Types in `src/prices/types.ts` |
| `green/parks.geojson` | One feature per park, joined from the source's maintenance parts and simplified to 1.5 m: `parkId`, `name` (or null), `useClass`, `areaM2` |

## 8. Decisions

| # | Decision | Reason |
|---|---|---|
| D1 | MapLibre GL JS with OpenFreeMap tiles | Open source, no key; OpenFreeMap allows browser access (verified) |
| D2 | MOTIS `one-to-all` as the reachability engine | Returns travel time to every reachable stop in one call; verified working for Tampere; same API hosted and self-hosted |
| D3 | Start on the hosted Transitous instance, move to self-hosted in Phase 5 | Fastest route to a working map; self-hosting removes dependence on a community service |
| D4 | Hexagon grid coverage computed in the browser | Instant slider, simple, and every cell carries a time for later scoring |
| D5 | TypeScript for both app and pipeline | One toolchain; no dataset needs reprojection or heavy geoprocessing |
| D6 | City green cover as WMS raster tiles | The land-cover layer has 3.69 million polygons; the city's WMS serves it ready-drawn with browser access (verified) |
| D7 | No backend until needed | Keeps the tool trivially runnable |
| D8 | Generated data is not committed | The pipeline can rebuild it; the land-cover layer's licence is unconfirmed |
| D9 | Corine Land Cover 2024 for region-wide green space | One method and year for every municipality, open licence, and raw data for a green share per cell; compared with OpenStreetMap in `DATA_SOURCES.md` |
| D10 | MIT licence for the code and documentation | Short and permissive; with the public repository it meets the open-source condition of Transitous |

## 9. Known limitations and risks

- **Walking is approximated** by straight-line distance. Around Pyhäjärvi and
  Näsijärvi this can shade places that need a long walk around water. Mitigation
  in Phase 2: lakes themselves are not shaded, but a far shore still can be. Proper fix in Phase 5: walking
  times from the self-hosted engine.
  Observed error: 5 minutes too fast for one last walk in Nokia (see the Phase 2
  acceptance check in `PLAN.md`).
- **Trains count as public transport.** Coverage includes VR trains, which Nysse's
  own journey planner may not offer. Only local trains (M and R) are drawn;
  long-distance trains also stop at Nokia, Tesoma, Lempäälä and Orivesi, and count in
  coverage without being shown.
- **Single-departure coverage is noisy.** Addressed by FR-3.8 in Phase 5.
- **Timetable horizon.** Coverage is only available for dates inside the feed.
- **Hosted routing is a community service.** Its policy allows light,
  non-commercial use: at most 720 routing requests per 24 hours, and published
  open-source code for anything beyond light prototyping. It may change or become
  unavailable. See `DATA_SOURCES.md`.
- **MOTIS API stability.** The API has changed between versions; pin the version
  when self-hosting and keep all calls inside `MotisProvider`.
- **Rents are coarse.** Statistics Finland's current rent table has only three
  sub-areas for Tampere, and none for its neighbours. The postal-code rent table was
  archived with data to 2025Q4. Both are averages of running tenancies, which lag
  behind the asking rents of new ones.
- **Sale prices are annual and suppressed for small counts.** They cover old dwellings
  in housing companies only, not detached houses.
- **City green data ends at the Tampere border.**
- **Listing data has no open source.** Phase 6 depends on manual entry unless a
  site grants access.

## 10. Open questions

1. Resolved: the repository is public under the MIT licence (decision D10).
2. Resolved: the region-wide green source is Corine Land Cover 2024 (decision D9).
3. Resolved: archived postal-code rents (to 2025Q4) are shown as a separate choice
   beside the current coarse rents, marked with their last quarter.
4. Resolved: local trains M and R are drawn, with their stations from Nokia to
   Toijala, from the Digitraffic rail feed (decided 25 Dec 2026).
5. Geocoding service for Phase 6.
