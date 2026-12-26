# Plan

Status: draft 1, 25 December 2026. Phases 0 to 4 are done, except for
the optional P3-5. Phase 7 is built; its travel times are checked, with open points under its acceptance.

Phases are ordered so that each one ends with something usable on the map.
Requirement IDs (FR-x.y) refer to [SPEC.md](SPEC.md). Tick tasks as they are
done and keep this file current.

| Phase | Outcome | Depends on |
|---|---|---|
| 0 | Project skeleton with a base map | none |
| 1 | Lines and stops on the map | 0 |
| 2 | Travel-time coverage with time and departure selection | 1 |
| 3 | Green space overlay | 0 |
| 4 | Price overlay | 0 |
| 5 | Self-hosted routing, better walking, departure windows | 2 |
| 6 | Listings | 2, 4 |
| 7 | Area score: the best places by travel time, nature, shops and price | 2, 4; car times also need P5-1 |

Phases 3 and 4 are independent of 1 and 2 and of each other. Phase 7 does not need
Phase 6, and can come before it.

## Phase 0: Skeleton

Outcome: `npm run dev` opens a map of Tampere with an empty layer panel.

- [x] P0-1 Scaffold Vite + TypeScript (strict) + MapLibre GL JS.
- [x] P0-2 Add Vitest, ESLint, Prettier and npm scripts: `dev`, `build`, `test`, `lint`, `data`.
- [x] P0-3 Base map from OpenFreeMap, centred on Keskustori, with attribution (FR-1.1, FR-1.3).
- [x] P0-4 Layer registry and generated layer panel with toggle and opacity (FR-1.2, spec 6.6).
- [x] P0-5 Configuration module: study area, default view, walking parameters, service URLs.
- [x] P0-6 Read and record the licence or usage terms of: Nysse GTFS and Journeys API, City of Tampere GeoServer data, Statistics Finland tables and Paavo, OpenFreeMap, Transitous. Write the result into `DATA_SOURCES.md`.
- [x] P0-7 Replace the "Current state" section of `AGENTS.md` with the real commands.

Acceptance: map loads, pans and zooms; `npm test` and `npm run lint` pass; P0-6 has a recorded answer for every source.

## Phase 1: Transit network

Outcome: every Nysse line and stop is visible and inspectable.

- [x] P1-1 Pipeline `transit`: download the GTFS zip to `data/raw/` (skip when unchanged), inspect which files it contains, and record that in `DATA_SOURCES.md`.
- [x] P1-2 Build `transit/lines.geojson`: one feature per line and direction pattern, with mode and colour. Fall back to the Journeys API geometry if the feed has no shapes.
- [x] P1-3 Build `transit/stops.geojson` with the lines serving each stop, and `transit/meta.json` with feed validity.
- [x] P1-4 Line layer coloured by mode; stop layer from a suitable zoom (FR-2.1, FR-2.2).
- [x] P1-5 Stop popup and line highlight (FR-2.3, FR-2.4).
- [x] P1-6 Mode and line-number filters; feed validity display (FR-2.5, FR-2.6).
- [x] P1-7 Check whether local trains are in the feed; answer spec open question 4. (Not in the feed, but in the routing results.)
- [x] P1-8 Unit tests for the GTFS-to-GeoJSON conversion using a small fixture feed.

Acceptance: line count and stop count on the map match the feed; tram lines 1 and 3 are visibly distinct from buses; selecting a stop lists its lines correctly for three hand-checked stops.

## Phase 2: Travel-time coverage

Outcome: click a spot, pick a time and departure, see the reachable area.

- [x] P2-1 Read the MOTIS OpenAPI description for `one-to-all`; confirm parameter names, the maximum allowed travel time, arrive-by, and walking-related parameters. Record in `DATA_SOURCES.md`.
- [x] P2-2 `RoutingProvider` interface, `MotisProvider`, and `FixtureProvider` with a recorded response (spec 6.2).
- [x] P2-3 Origin picking by map click, with a marker (FR-3.1).
- [x] P2-4 Controls: travel-time slider, departure date and time, limited to feed validity (FR-3.2, FR-3.3).
- [x] P2-5 Coverage computation on an H3 grid, including walk-only reach (FR-3.4, spec 6.3).
- [x] P2-6 Slider re-shades from the cached result without a request (FR-3.5).
- [x] P2-7 Request handling: debounce, cancel superseded requests, cache per origin and departure, clear error message when the service fails.
- [x] P2-8 Exclude cells in water from shading. (Done by drawing the base map's water over the shading; see spec 6.3.)
- [x] P2-9 Graduated bands and hover read-out (FR-3.6, FR-3.9).
- [x] P2-10 Arrive-by mode, if P2-1 confirms support (FR-3.7).
- [x] P2-11 Expose `travelTimeAt(position)` for later use by listings.
- [x] P2-12 URL state for view, layers, origin, time and departure (FR-1.4).
- [x] P2-13 Unit tests for coverage computation with the fixture provider.

Acceptance: from Keskustori on a weekday at 08:00 with 30 minutes, the shaded area follows the tram and trunk bus corridors and looks plausible against Nysse's own journey planner for five hand-checked destinations; a 03:00 departure gives a visibly smaller area; moving the slider does not trigger network requests.

Checked on 25 December 2026 for Tuesday 12 January 2027, leaving Keskustori
(61.4981, 23.7610) at 08:00. Minutes from 08:00 to arrival, against the first
arrival offered by reittiopas.tampere.fi:

| Destination | Position | Nysse | This tool |
|---|---|---|---|
| Hervanta | 61.4505, 23.8505 | 30 (tram 3) | 32.5 |
| Lentävänniemi | 61.5290, 23.6935 | 31 (tram 1) | 30.4 |
| TAYS | 61.5063, 23.8150 | 21 (tram 1) | 20.9 |
| Pirkkala | 61.4594, 23.6446 | 43 (bus 30) | 39.9 |
| Nokia | 61.4770, 23.5090 | 46 (bus 72) | 36.4 |

Nokia differs for two reasons. The tool uses a VR train that Nysse's planner did
not offer; with it, the routing service itself finds 43 minutes. The rest is the
last walk: 13 minutes along streets, but 8 by the straight-line estimate. P5-4
addresses that. The 03:00 area is visibly smaller, and the slider sends no
requests.

## Phase 3: Green space

Outcome: green space is visible across the study area.

- [x] P3-1 City green cover as a WMS raster layer with opacity control (FR-4.1).
- [x] P3-2 Pipeline `green`: fetch the parks layer as WGS84 GeoJSON, simplify, build `green/parks.geojson`; park popup (FR-4.3).
- [x] P3-3 Compare region-wide candidates (OpenStreetMap extract, SYKE Corine, Urban Atlas, MML) on the map for three neighbouring municipalities; choose one and record why (spec open question 2). (Corine 2024, chosen by the user on 25 December 2026; reasons in `DATA_SOURCES.md`.)
- [x] P3-4 Add the chosen region-wide layer (FR-4.2).
- [ ] P3-5 Optional: green share per hex cell (FR-4.4).

Acceptance: Pyynikki, Kauppi and Hervanta's forests show as green in the city layer; the region-wide layer covers Pirkkala, Nokia and Kangasala.

## Phase 4: Prices

Outcome: postal-code price map with type and year selection.

- [x] P4-1 Pipeline `prices`: fetch Paavo postal polygons for the study area; build `prices/postal-areas.geojson`. 133 areas.
- [x] P4-2 Fetch table 13mu for those postal codes; build `prices/sale.json`, keeping suppressed values as null and keeping sale counts. The table has 92 of the 133 areas.
- [x] P4-3 Choropleth with legend, dwelling-type and year selectors, "no data" styling (FR-5.1 to FR-5.3).
- [x] P4-4 Rents: fetch table 15fa; find the definition of the Tampere sub-areas; decide with the user whether to add the archived postal-code table (decided 2026-12-25: yes, as a separate choice with its end date); build `prices/rent.json` (FR-5.4).
- [x] P4-5 Expose `priceAt(position)` for later use by listings.
- [x] P4-6 Optional: price trend chart for a selected area (FR-5.5). It follows the chosen place.
- [x] P4-7 Unit tests for the statistics parsing (`tests/prices.test.ts`).
- [x] P4-8 Added on request 2026-12-25: totals from a dwelling size (FR-5.6), and colours with more contrast.

Acceptance: values for 33100, 33500 and 33720 on the map equal the figures in Statistics Finland's web interface for the same year and type.

Accepted 2026-12-25: table 13mu was opened on pxdata.stat.fi for the three areas, and
all 408 values (4 dwelling types, 2009 to 2025, price and number of sales) equal those
the app shows, including which ones are withheld or missing. Rents were not compared.

## Phase 5: Self-hosted routing

Outcome: coverage no longer depends on a community service, walking follows the street network, and departure windows work.

- [x] P5-1 (done 2026-12-25; settings in `routing-engine/`, import 24 s) Run MOTIS locally in Docker with the Nysse GTFS, the Digitraffic rail GTFS and a Finland OpenStreetMap extract; pin the version; document the commands in `README.md`.
- [x] P5-2 Point `VITE_ROUTING_BASE_URL` at the local server; confirm results match the hosted service for the Phase 2 acceptance cases (results below).
- [ ] P5-3 Script to refresh the engine's data when the timetable feed changes.
- [ ] P5-4 Replace straight-line walking with street-network walking, using what P2-1 found the engine offers.
- [ ] P5-5 Departure-window mode: sample several departures, show the median per cell (FR-3.8).
- [ ] P5-6 Optional: two origins with an intersection view (FR-3.10).

Acceptance: with the routing URL set to the local server, coverage works for a fresh origin and the browser makes no request to the hosted routing service; lakeshore cells no longer show unrealistic walking reach.

P5-2, checked 2026-12-25. The Phase 2 trips, leaving Keskustori on 12 January 2027 at
08:00, in minutes:

| Destination | Nysse | Hosted | Own engine |
|---|---|---|---|
| Hervanta | 30 | 32.5 | 31.7 |
| Lentävänniemi | 31 | 30.4 | 30.4 |
| TAYS | 21 | 20.9 | 19.9 |
| Pirkkala | 43 | 39.9 | 42.3 |
| Nokia | 46 | 36.4 | 39.2 |

At 03:00 both give the same. Where they differed most for arrivals at 08:00 on 28
December, Nysse's planner was nearer to the own engine. Minutes from leaving to 08:00:

| From | Nysse | Hosted | Own engine |
|---|---|---|---|
| Siitamantie, 61.5390, 24.0557 | 62 | 44, by a coach outside Nysse's network | 57 |
| Kaukajärventie, 61.4748, 23.9139 | 40 | 59 | 36 |
| Toivionkatu, 61.4570, 23.7114 | 48 | 58 | 44 |

The browser made no request to the hosted service. Walking from the last stop is still a
straight-line estimate (P5-4).

## Phase 6: Listings

Outcome: housing ads appear on the map with travel time, green and price context.

- [x] P6-1 `Listing` type, `AdReader` interface, store in the browser (spec 6.4). JSON export is left for P6-4.
- [x] P6-2 Geocoding: the local engine's own address search. 41 of 45 real addresses found to the building, 4 to the street.
- [x] P6-8 Import by pasting copied rental ads; pasting again adds more (FR-6.7).
- [x] P6-10 Read copied Oikotie pages, and recognise homes advertised on both sites.
- [x] P6-11 Sortable table of homes with €/m² and the area's average; "Find places" split into Homes, Areas and Criteria.
- [x] P6-9 Rank homes by the area score with their own rent; list, numbered markers, hover card, details (FR-6.8).
- [x] P6-12 Added on request 2026-12-26: several named lists of homes, with export and import as JSON (FR-6.9); a table that widens with the window.
- [x] P6-13 Added on request 2026-12-26: homes for sale from copied Etuovi and Oikotie pages; right-of-occupancy homes are told apart by price per m² and not ranked by it.
- [ ] P6-3 Manual entry form (FR-6.1, FR-6.2).
- [ ] P6-4 File import of homes from a spreadsheet, as CSV (FR-6.3). JSON export and import came with P6-12.
- [x] P6-5 Markers with a hover card showing travel time and area price (FR-6.4). Shown while "Find places" is open; times are to its destinations, not to the origin.
- [ ] P6-6 Filters by price, size and coverage (FR-6.5).
- [ ] P6-7 Decide with the user which further sources to pursue: alert-email parsing, or asking a listing site for data access (FR-6.6).

Acceptance: a listing added by hand appears at the right address with a travel time that matches the coverage layer.

## Phase 7: Area score

Status: all steps built 2026-12-25; acceptance is open. Design in spec section 6.7.

Outcome: the map shows which residential areas best fit the user's own weighting of
travel time, nature, shops and price, and why.

Step A, from data the app already has plus the land cover:

- [x] P7-1 Pipeline `score`: fetch Corine 2024 class codes for the study area; build `score/cells.json` with the residential hexagons and their postal codes. Check on the map that known residential areas are included and tune the 5 % share. 8,582 hexagons in 125 of the 133 postal areas; 5 % kept.
- [x] P7-2 Scoring as a pure function, with unit tests: points, weights, ruling out, missing values (FR-7.6, FR-7.9).
- [x] P7-3 The score panel on the right, opened with "Find places", and what it hides and brings back (FR-7.12). In it, destinations: set on the map, named, with arrival time; public transport times for each; kept in local storage (FR-7.2, FR-7.11).
- [x] P7-4 Score overlay with price and public transport criteria, adjustable in the panel; legend, reset, and the points of a hovered or clicked hexagon (FR-7.1, FR-7.4, FR-7.7, FR-7.8). **First usable version.**
- [x] P7-5 List of the ten best places (FR-7.10).

Step B, nature and shops:

- [x] P7-6 Add distances to green areas, lakes and grocery shops to `score/cells.json`, after choosing the source of shops (one Overpass query); add the three criteria (FR-7.5). The land-cover data also allows the green share of P3-5. Estimated walks to shops against routed ones, 292 hexagons on 2026-12-25: median 3 % too short, one in twenty too short by more than a third.

Step C, car:

- [x] P7-7 On the local server from P5-1, raise `onetomany_max_many` and measure how long car times for all residential hexagons take. Report to the user before building on it. All 8,582 in about 0.4 s; the user asked for P7-8 in the same go.
- [x] P7-8 `carTimes` in `MotisCarProvider`, with a base URL of its own; car criterion with traffic and parking allowance; "unavailable" state without a local engine (FR-7.3).

After the acceptance check:

- [x] P7-9 Added on request 2026-12-25: score the middle travel time of five arrivals around the chosen time (spec 6.7), with requests to the routing service sent one at a time.
- [x] P7-10 Added on request 2026-12-25: three-year average prices with marked estimates for areas without one (FR-7.4); travel limits up to 90 minutes instead of 60; "Travel by" for each destination; a list of data sources in use (FR-7.13); a left panel with one section open at a time.
- [x] P7-11 Added on request 2026-12-25: a timetable date for "Find places", starting on the next weekday that is not a public holiday.
- [x] P7-12 Added on request 2026-12-25: score the best trip in the hour before arrival instead of the middle of five arrivals (P7-9), and show the wait after it (spec 6.7).
- [x] P7-13 Added on request 2026-12-25: a hover card with a bar for each criterion.
- [x] P7-14 Added on request 2026-12-25: a rule of its own for forests of at least 20 ha; green areas start with weight 1 instead of 2 (spec 6.7).
- [x] P7-15 Added on request 2026-12-25: the shop's name and the number of sales or tenancies on the hover card.
- [x] P7-16 Added on request 2026-12-25: availability from sales or tenancies, with points and ruling out (FR-7.14).
- [x] P7-17 Added on request 2026-12-26: named profiles of destinations and criteria, with export and import (FR-7.16).

Acceptance:

- For three places, points worked out by hand from the shown values equal the score on the map.
- For those places, public transport times differ from Nysse's journey planner, and car times without allowance from a public route planner, by at most 5 minutes.
  Car, checked 2026-12-25 against Google Maps in light holiday traffic, to Keskustori:
  Hervanta 13 min against 16, Nokia 16.5 against 21 to 22, Lempäälä 20.5 against 26.
  **Not met for Lempäälä, borderline for Nokia:** the engine drives about a fifth
  faster. With the starting allowance of 20 %, all three are within about 2 minutes.
  Public transport, checked 2026-12-25 against Nysse's planner, arriving at Keskustori by
  08:00 on Monday 28 December, from five hexagon centres:

  | From | App | Leave at, app / planner | Trip in the planner |
  |---|---|---|---|
  | Tesoma | 24 min | 07:36 / 07:35 | 22 min, there at 07:57 |
  | Kaukajärvi | 28 min | 07:32 / 07:34 | 21 min, there at 07:55 |
  | Lempäälä | 40 min | 07:20 / 07:19 | 26 min, there at 07:46 |
  | Hervanta | 30 min | 07:30 / 07:27 | 28 min, there at 07:55 |
  | Lentävänniemi | 28 min | 07:32 / 07:31 | 27 min, there at 07:59 |

  **Met for when to leave (within 3 minutes), not for the length of the trip:** the app
  also counts the wait at the destination until the arrival time, 7 minutes too much for
  Kaukajärvi and 14 for Lempäälä. The result therefore hangs on the exact arrival time:
  over arrivals from 07:40 to 08:10, five minutes apart, a typical hexagon's time varies
  by 13 minutes (median of 1,319). Evened out in P7-9.
- With the score panel closed, the page differs from today only by one button; closing the panel restores the layers that were visible.
- Moving a weight sends no routing request and updates the map within 200 ms.
- With estimates switched off, a place without a price is shown as incomplete, not as cheap or poor.

Checked for step A on 2026-12-25: points of three places worked out by hand from the
shown values (Tesoma 78, Kaukajärvi 71, Lempäälä 66) equal the app's; recalculating takes
about 30 ms and sends no request; closing the panel brings the layers back. Travel times
to a destination were not yet compared with Nysse's journey planner.

## Decisions needed from the user

| When | Decision |
|---|---|
| Before regular use of Phase 2 | Decided: the code is public under MIT at https://github.com/aharjajarvi/tampere-housing-map, as Transitous expects beyond light prototyping. The routing credit on the map links to it as contact information |
| Phase 3 | Ask the City of Tampere to confirm the land-cover layer's licence |
| Any time | Decided 2026-12-25: local trains M and R are drawn, with their stations, from the Digitraffic rail feed. Long-distance trains are not |
| Phase 4 | Decided 2026-12-25: archived postal-code rents are shown, marked with their last quarter |
| Phase 6 | Which listing sources to pursue beyond manual entry |
| Phase 7 | Decided 2026-12-25: areas without a price get a marked estimate, which can be switched off |
