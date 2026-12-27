# Plan

Status: draft 1, 25 December 2026. Phases 0 to 5 are done. Phase 7 is built; its travel times are checked, with open points under its acceptance.
Phase 8 is built and checked. Phase 12 is built for Windows and Linux; a try on another computer is open.
Phases 13 to 15 are built.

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
| 8 | How steady the ranking is, own ratings and notes on homes, the trip behind a travel time | 6, 7; trips also need P5-1 |
| 9 | Travel-time gradient, transfer boundaries, stop timetables | 1, 2 |
| 12 | A package that runs without installing anything | 5 |
| 13 | Find places in one panel, with homes edited in the table | 6, 7, 8; address search also needs P5-1 |
| 14 | Walks along streets to services and nature | 7; needs P5-1 |
| 15 | Beaches, swimming halls, outdoor gyms and tracks | 7, 11 |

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
- [x] P3-5 Optional: green share per hex cell (FR-4.4). Built 2026-12-26, for the whole region. The shares of 300 hexagons equal a plain count of their pixels.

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
- [x] P5-3 Script to refresh the engine's data when the timetable feed changes: `npm run engine` (spec 6.8).
- [x] P5-4 Replace straight-line walking with street-network walking, using what P2-1 found the engine offers. Also in the area score's public transport times.
- [x] P5-5 Departure-window mode: sample several departures, show the median per cell (FR-3.8).
- [x] P5-6 Optional: two origins with an intersection view (FR-3.10).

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

The browser made no request to the hosted service. Walking from the last stop was still a
straight-line estimate then (P5-4).

P5-3 to P5-6, checked 2026-12-26 on the own engine. The Phase 2 trips again, in minutes, with walks
estimated as before and along streets:

| Destination | Nysse | Estimated | Along streets |
|---|---|---|---|
| Hervanta | 30 | 31.7 | 32.2 |
| Lentävänniemi | 31 | 30.4 | 30.6 |
| TAYS | 21 | 19.9 | 23.7 |
| Pirkkala | 43 | 42.3 | 43.2 |
| Nokia | 46 | 39.2 | 40.9 |

- Walks: residential hexagons get a median of 1.4 minutes more, and one in twenty about 7 or more. Of 3,859 with a time to
  Keskustori within 90 minutes, 111 lost it, as every stop is over 20 minutes away along the streets or the trip
  takes too long. Trips that take over 3 minutes longer than their scored time fell from 12 to 3 of about 100 to
  Keskustori, and from 7 to none to Hervanta.
- Window: 13 departures from Keskustori take 0.2 s to load and 0.1 s to work out. Within the hour, a typical hexagon's
  time varies by 10 minutes.
- Two places: adding, moving, removing and the bookmarkable address were tried in the app.
- The script took 40 s in all, walks included, and 2 s when nothing had changed. MOTIS found its own inputs
  unchanged and imported nothing. No newer timetable was out; in a separate trial MOTIS did import an altered copy of the feed under the
  same name again, and skipped an unchanged one.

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
- [x] P6-3 Form for adding a home by hand, and for editing any home (FR-6.1, FR-6.2). Built 2026-12-26.
- [x] P6-4 Export and import of homes as CSV for spreadsheets, with ratings and notes (FR-6.3). Built 2026-12-26. JSON export and import came with P6-12.
- [x] P6-5 Markers with a hover card showing travel time and area price (FR-6.4). Shown while "Find places" is open; times are to its destinations, not to the origin.
- [x] P6-6 Filters by price, size and coverage (FR-6.5). Built 2026-12-26, with the travel time from the chosen place in the table and a home's details (FR-6.4).
- [ ] P6-7 Decide with the user which further sources to pursue: alert-email parsing, or asking a listing site for data access (FR-6.6).

Acceptance: a listing added by hand appears at the right address with a travel time that matches the coverage layer. Checked 2026-12-26 with Hämeenkatu 10: found to the building, and 22 min without transfers both in the table and on the map.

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

## Phase 8: Trust and compare the results

Status: built 2026-12-26. The ideas come from similar open-source projects:
[FlatScorer](https://github.com/Aduneer/FlatScorer) (step A),
[hemnet-commuter](https://github.com/ewels/hemnet-commuter) (step B) and
[time2reach](https://github.com/econaxis/time2reach) (step C). Only the ideas are used, no code.

Outcome: the user sees whether a ranking depends on one weight, can keep their own verdict on
each home, and sees the trip behind a travel time.

The steps do not depend on each other. A and B both change `src/listings/rank.ts` and `table.ts`,
so they are done one after the other. Each step adds its requirements to `SPEC.md` in the same
change.

### Step A: Does the ranking hold? (new FR-7.17, FR-6.10)

Every weight in use is moved one step down and one step up, one at a time, within 1 to 5. Limits,
switches and values stay, so what is ruled out or incomplete stays so.

- **Best places** say "steady" when a best place is found within 1 km in every try. Otherwise they
  name the criteria that move them out, for example "depends on: price, forest".
- **Homes** show the range of their rank over the tries, for example "2 (1–4)".

One step and not FlatScorer's 20 %, after trying both on 2026-12-26 with starting weights, two-room
flats for sale and arrivals at 08:00 on 12 January 2027. Tries in which each of the ten best
places kept a best place within 1 km:

| Destinations | Weights ± 20 % | Weights ± 1 step |
|---|---|---|
| Keskustori | 11 or 12 of 12 | 10 of 10 for the first six, 6 of 10 for the tenth |
| Keskustori and Hervanta | 14 of 14 for eight, 11 of 14 for two | 12 of 12 for the first six, 7 of 12 for the last two |

With 20 % nearly everything looks steady. A step is also what the slider does. The tries took
26 to 35 ms for all 8,582 hexagons.

- [x] P8-1 `src/score/stability.ts`, pure functions: the weight variants, and scores worked out again from the points in `Score.parts` without assessing the places anew. Tests: weights at 1 and 5 are moved one way only; criteria that are off are left out; one criterion alone gives no verdict, as its weight changes nothing.
- [x] P8-2 Best places: the verdict for each, with the names of the criteria. Worked out after the map is drawn and dropped when settings change again, so that sliders stay as fast as now.
- [x] P8-3 Homes: range of ranks in the list, hover card, details and table. Ranks are counted as in `rankHomes`, where equal whole points share one.
- [x] P8-4 Measure how far estimated prices are off, by estimating areas whose price is known. Then decide whether estimates also get a try with a higher and a lower price. In the trial 60 % of the hexagons had an estimated price, but only 4 to 9 % of the best 3 % did.
  Measured: a median of 5 to 23 points for the price, one in five by more than 13 to 45 (spec 6.7). Decided against a try of its own: it would say little about the best places, and estimates are marked.

Acceptance:

- For one best place marked as depending on a criterion, moving that slider by hand one step takes it off the list; one marked steady stays for every slider.
- A home's range equals the ranks seen when moving the sliders by hand, for three homes.
- Moving a weight still updates the map within 200 ms, with four destinations by both public transport and car.

Checked on 2026-12-26 in the app, with Keskustori and Hervanta, all starting weights and six made-up
homes: every slider was moved by hand one step each way, 13 changes. The verdicts of all ten
places and the ranges of all six homes were what the changes gave. With four destinations by
both ways, a change of weight held the page for about 0.1 s in all, and the verdicts for
another 0.1 s after it.

### Step B: Own verdict on homes (new FR-6.11)

Each home gets a rating, yes, maybe or no, and a free note. They belong to the home in its list and
are kept, exported and imported with it.

- The score does not change: it stays what the criteria say.
- A home rated "no" loses its rank, goes last and is faded on the map; the others move up. It is
  kept, so pasting its ad again does not bring it back as new, which removing it does.
- Notes can hold names or phone numbers. They stay in the browser, but an exported file has them,
  and the app says so at the export.

- [x] P8-5 `Listing` gets `rating` (or null) and `note` (text, at most 2,000 characters). In `store.ts`, `upgrade` fills them in for homes saved earlier; a damaged rating or note is reset and does not lose the home. Tests: old saved lists load, pasting an ad again keeps both, export and import keep both.
- [x] P8-6 Rating buttons and a note field in the home's details (`showSelected` in `src/listings/index.ts`; `SelectedPlace` in `src/score/panel.ts` needs a place for them). The details are drawn anew on every refresh, so the note field must be kept while its home is selected, and saving a note must not redraw: otherwise text is lost while travel times load, or a click right after typing does nothing.
- [x] P8-7 `rankHomes` leaves out homes rated "no"; faded markers and rows; the rating in the list and hover card.
- [x] P8-8 Table: columns for rating and note, both sortable. A filter for the list, table and map: all, without "no", or only "yes" and "maybe".

Acceptance:

- A list saved before this step opens with every home in place.
- Rating and note survive a reload, pasting the same ad again, and export followed by import.
- Typing a note while travel times load loses nothing.

Checked on 2026-12-26 in the app: a list from before this step opened with its six homes; a note typed
while times loaded was kept, and the click on "No" right after it counted. Pasting again, and export and
import, are covered by tests.

### Step C: The trip behind a travel time (new FR-7.18)

Selecting a place or home draws its trip to each destination that counts by public transport, and
lists the legs: walk 7 min, bus 8B 05:39–05:58, walk 2 min. Resting the pointer on a place
previews it.

**Only with an engine of one's own**, like car times (D13). Every place looked at is a request, which
does not suit the hosted service's daily limit, and the positions of homes should not leave the
computer. Without such an engine the panel looks as it does now.

`one-to-all` tells no route, so this asks the engine's `plan` for one trip. Tried on 2026-12-26
(`DATA_SOURCES.md`): four trips took 45 to 77 ms each. It gets an interface of its own beside
`CarRoutingProvider`:

```ts
interface TripQuery {
  origin: LonLat;
  destination: LonLat;
  arriveBy: Date;
}

interface TripProvider {
  readonly attribution: string;
  /** Null when there is no trip. */
  trip(query: TripQuery, signal?: AbortSignal): Promise<Trip | null>;
}
```

The arrival asked for is the destination's time minus `waitMinutes` of the place, so that the trip
is the one that was scored.

- [x] P8-9 Types, `MotisTripProvider` and its parser, created only for a server that is not the hosted one. The response is checked like the others; lines come as encoded polylines with 6 decimals. Tests with a recorded response, including a trip on foot only, which may come under `direct`.
- [x] P8-10 Trips drawn like streets run: `with_shapes: true` in `routing-engine/config.yml`, then a new import. Now rides are straight lines from stop to stop, although the Nysse feed has shapes. Check the rail feed, and measure import time, memory and the size of a response.
  Both feeds have usable shapes. The import took 84 s and up to 2.7 GB of memory; the data grew from 1.12 to 1.14 GB and a response by 2 to 5 %. Travel times to 2,526 stops stayed the same.
- [x] P8-11 Overlay for the trip of the selected place or home, above the score, coloured by mode and dashed for walks; its legs in the details. Not listed among the layers. Earlier requests are cancelled, and trips are kept for the visit by place, destination and time.
- [x] P8-12 Preview on hover after the pointer has rested for about 200 ms, drawn thinner, with the selected trip kept in view. Try it out before keeping it: it may be too restless on the map. Kept: thin lines that wait for the pointer to rest did not get in the way.
- [x] P8-13 Compare the length of the trip with the scored time for a sample of about 200 hexagons. Scored times estimate the walk at the home end from a straight line (P5-4), so they can differ. When they differ by more than 3 minutes, say so by the legs.
  Said only when the trip is longer: 24 of 199 to Keskustori and 13 of 206 to Hervanta. No trip was found for 5 and 4. Scored times can be up to a step (3 min) too long by design. The engine's 15-minute limit on the first walk had to be raised to 30: with it, more trips were missing or hours too early.

Acceptance:

- For the five places in the Phase 7 acceptance table, lines and departure times match Nysse's planner, or the difference is explained.
- With the hosted service configured, no `plan` request is sent.
- Moving the pointer across the map sends no request until it rests.
- When the engine stops, the score stays usable and the details say that the trip could not be loaded.

Checked on 2026-12-26. Trips to Keskustori by 08:00 on Monday 28 December, the engine's last one against
the last one of Nysse's planner, from five places near those of Phase 7:

| From | Engine | Nysse's planner |
|---|---|---|
| Tesoma | 07:29–08:00, bus 8B at 07:39 | 07:27–07:57, bus 4 at 07:36 |
| Kaukajärvi | 07:30–07:57, bus 8A at 07:37 | 07:30–07:55, bus 8A at 07:37 |
| Lempäälä | 07:17–07:46, train R at 07:23 | 07:17–07:46, train R at 07:23 |
| Hervanta | 07:27–07:57, tram 3 at 07:32 | 07:30–07:55, tram 3 at 07:32 |
| Lentävänniemi | 07:19–08:00, bus 21 at 07:33, tram 1 | 07:20–07:59, bus 21 at 07:33, tram 1 |

From Tesoma the engine also has the planner's bus 4, at 07:36, but prefers a bus that leaves
later and arrives at 08:00 sharp. In Hervanta its walks are 2 to 4 minutes longer. Moving the pointer sent
nothing, and resting it one request per destination. With requests made to fail, the score stayed, the
details said so, and "Try again" worked; the engine itself was not stopped. That the hosted service gets
no such request follows from there being no provider for it, which a test checks.

### Order

A, then B, then C. A has the least to build and shows how far the current results can be trusted.
B is the most useful once homes are being viewed. C is the largest, and P8-10 is best done
together with P5-3, since both run the import again.

## Phase 9: Clearer travel times and stop timetables

Status: built 2026-12-26, on request.

- [x] P9-1 Colour travel times on a continuous scale over the whole chosen limit (FR-3.6).
- [x] P9-2 Outline and label areas by number of transfers (FR-3.11).
- [x] P9-3 Pipeline: departures of every stop and station by calendar day.
- [x] P9-4 Timetable of a stop with a choice of date, the full day by hour, and how often lines run (FR-2.7).
- [x] P9-5 Start on a usual weekday and warn on unusual ones (FR-2.8).

Checked on 2026-12-26. All departures equal the local routing engine's own lists, to the minute, at four Nysse
stops on 31 December and 1, 12, 16 and 17 January (20 lists of 43 to 923 departures), and at Lempäälä station on 12 and 16 January. Going from 30 to 60
minutes redraws colours and boundaries in under 20 ms, without a request. Timetables on Nysse's website were
not compared.

Added on request the same day, to the trips of Phase 8:

- [x] P9-6 Trips stand out: wider lines, faded timetable lines, and a hover box that keeps off them (FR-7.18).
- [x] P9-7 Routes by car beside those by public transport (FR-7.18).
- [x] P9-8 Transfers and lines in the hover box (FR-7.19).

Trips were reported to be straight between stops. They were until the import with `with_shapes` of
P8-10. After it, in about 860 rides on six dates, none was: buses, trams and local trains follow the lines of the map.
Trips already loaded in an open page stay as they were until it is reloaded.

## Phase 10: Finnish

Status: built 2026-12-26, on request.

- [x] P10-1 Every text in Finnish and English, with numbers, dates, credits and place names to match (FR-1.6).
- [x] P10-2 Follow the browser's language, with English for others, and a choice in the menu (FR-1.6).

## Phase 11: Services on the map

Status: built 2026-12-26, on request. Scored since later the same day.

- [x] P11-1 Compare the city's data with OpenStreetMap for daycares, schools and health services.
- [x] P11-2 Pipeline: `services/places.geojson` from both (FR-8.1).
- [x] P11-3 Layer with an icon and a switch for each type, and popups (FR-8.1, FR-8.2).
- [x] P11-4 Walks to schools, daycares, health centres and pharmacies as criteria (FR-7.5).
- [x] P11-5 A dropdown for adding criteria in place of a list of switches (FR-7.20).

## Phase 12: Package for people who are not developers

Outcome: someone without Docker or Node.js extracts a zip and starts the tool, routing included, with a double-click.

Tried first, on 2026-12-26: MOTIS 2.11.4 for Windows imported the same data in 59 s, served the app too, and gave
the same answers as the engine in Docker to 12 queries (public transport, car times to 8,582 places, walks, addresses, one trip).

- [x] P12-1 The app can use the address it was loaded from as its routing server (spec 6.9).
- [x] P12-2 `npm run package` makes the folder and the zip for Windows (spec 6.9).
- [x] P12-3 `Start.cmd`: opens the browser when ready, and handles a second start, a taken port and a folder not extracted.
- [ ] P12-4 Try the zip on a Windows computer without developer tools.
- [x] P12-5 The same for Linux: `start.sh` and an archive of its own. Its data has to be imported on Linux.
- [x] P12-6 Make it smaller with a street map of the region only. Compare the answers with the full map's.
- [x] P12-8 A version, in the package's names and in "About" with the data sources (FR-1.7). Starts at 1.0.0.
- [ ] P12-7 Decide how to share it and how often to renew it.

P12-1 to P12-3, checked 2026-12-26 on the developer's computer. The zip is 481 MB, 1.2 GB extracted. Extracted to a folder
with spaces, "&", "ä" and brackets in its path, and started with only Windows' own programs on the path, it answered within a few
seconds. The 12 queries above again gave the same answers as the engine in Docker, and all 137,417 walks between stops and
hexagons were equal. Closing the window stopped the engine. A second start only opened the browser. A port taken by
another program or version, a folder not extracted and an engine that fails each gave their message. Not
tried: a computer without developer tools, and Windows' warning about files from the internet (P12-4).

P12-5, checked 2026-12-26 on the developer's computer. The archive is 493 MB, 1.2 GB extracted. From a folder with spaces, "&",
"ä" and brackets in its path it opened the browser in under two seconds. 12 queries like those above gave the same answers as the
engine in Docker, and the app drew coverage from it. Closing the window and Ctrl+C stopped the engine. A second start only opened
the browser. A port taken by another version and an engine that stops each gave their message. It also ran in
bare containers of Ubuntu 20.04, Debian 10 and Ubuntu 26.04, without network, curl or `xdg-open`. Not tried: another computer, and
starting it from file managers.

P12-6, checked 2026-12-26 on Linux. The archive went from 493 MB to 50 MB, as `.tar.xz`, and from 1.2 GB to 0.3 GB extracted. Against the
engine in Docker, with the full map: all 137,417 walks between stops and hexagons were equal, and so were car times
from all 8,582 hexagons to 11 places, some in the corners of the study area. 30 trips between towns of the region took the same times.
The same stops were within an hour of 12 places, in both directions, except the stations of Vammala and Parkano outside the clipped map. For 12 of 14 addresses the first
answer was the same; the others were in Helsinki and Kihniö, outside the map, and something else was found in their place.

On Windows, checked 2026-12-26 on the developer's computer: the zip went from 481 MB to 75 MB, and from 1.2 GB to 0.28 GB extracted. Against the engine in
Docker, car times from all 8,582 hexagons to 8 places were equal, and so were 5 addresses. The same stops were within an hour of the 8 places, in both directions and at the same
times, except the stations of Vammala and Parkano, as on Linux. Started from a folder with a space and "ä" in its path, it answered in two seconds. The zip is in release 1.0.0.

## Phase 13: Find places in one panel

Outcome: results, details and criteria each get the whole panel, and homes are edited in the table.

Status: built 2026-12-26, after a clickable mockup (`docs/mockups/find-places.html`). Requirements are FR-9 and the design is section 6.10 of the
spec.

### Step A: Editable table

Works in the present panel, so it comes first.

- [x] P13-1 One module of fields for a home's facts, with the rules of `form.ts`: reading, checking, clearing, and an address in one cell. Tests: "57,5", "99.000", emptied values, an address without a municipality, a changed district only.
- [x] P13-2 Undo of the last change, as a module of its own, with its message (FR-9.9). Tests: an undone removal brings back position, rating, note and place in the list.
- [x] P13-3 Cells as fields, the keys, a fixed order while editing, and scores that follow without drawing the table anew (FR-9.8).
- [x] P13-4 "Edit facts" and "Compare distances"; adding a row; choice of list, "Paste ads" and "Export CSV" in the table.

### Step B: Results and details

- [x] P13-5 The panel in place of the left one, with views, back, Esc and focus, and an engine that does not answer reported in each (FR-9.1, FR-9.12). Split `src/score/panel.ts` by view first, without changing what it does.
- [x] P13-6 Results: summary, tabs, homes first, filters folded, profile beside the title (FR-9.2, FR-9.10).
- [x] P13-7 Details at full height, bars shared with the hover card, departure and arrival, previous and next (FR-9.3).
- [x] P13-8 Editing in the details with the fields of P13-1; remove `form.ts` (FR-9.8).
- [x] P13-9 Best areas by postal area, "Only in Tampere", and steadiness to match (FR-9.6). Tests for both functions.

### Step C: What matters

- [x] P13-10 Cards on one line, settings that open, new names for the limits (FR-9.4).
- [x] P13-11 Try the engine's address search with unfinished words and names of places, and record it in `DATA_SOURCES.md`. Then the search for destinations (FR-9.5).
- [x] P13-12 The question for a first destination, and "Leave out" on for new ones (FR-9.7).

### Step D: Phones

- [x] P13-13 The sheet with three heights, and the map fitted to what is left (FR-9.11).

### Step E: Finish

- [x] P13-14 Remove texts and styles no longer used. Bring spec 6.4 and 6.7 up to date, move FR-9 into the requirements it replaces, and renew the README's pictures with made-up homes.

Acceptance:

- [x] Lists, profiles and exported files from before the phase open with everything in place, and give the same scores.
- [x] At 1280 × 800 with five homes saved, all five are in view without scrolling.
- [x] The rent of ten homes can be changed with the keyboard alone, without a row moving, and each score follows within 200 ms.
- [x] A note typed in the details while travel times load loses nothing (as in P8-6).
- [x] Removing a home and undoing it brings back its rating, note and position.
- [x] With no destination, nobody is shown a list led by Valkeakoski without being asked for one first.
- [x] No postal area is twice among the best areas.
- [x] With the hosted service configured, no address is sent anywhere, and destinations can still be set on the map.
- [x] With the engine stopped, every view says so.
- [x] At 375 × 812 the selected home is in view on the map beside its details, and nothing scrolls the page sideways.
- [x] In Finnish, no text is cut off in any view.

Checked 2026-12-26 in a browser with made-up homes, at 1280 × 800 and 375 × 812, in both languages. A change in the table took 5 to 7 ms with ten homes.
The first rests on tests: how files are read and scores are counted did not change. The stopped engine was imitated by blocking requests to it. Not tried: a real phone, and a screen reader.

Left out on purpose, from the review of 2026-12-26: one colour layer at a time, folding the map's credits in wide windows, and home markers that can be reached
by keyboard. They do not depend on this phase.

## Phase 14: Walks along streets to what is nearby

Outcome: "Nearby, on foot" follows streets and paths where the engine is one's own, and estimates otherwise.

Status: built 2026-12-27. The design is in section 6.7 of the spec.

- [x] P14-1 Points along the edges of green areas, forests and lakes, and the shortest walk to each kind of target from every residential hexagon, in `npm run engine`. Tests.
- [x] P14-2 The app puts them in place of the estimates, and says which it uses. Without the file nothing changes.
- [x] P14-3 The same in the packages. In release 1.1.0.

Checked 2026-12-27 on the own engine, 8,582 hexagons:

- It took 99 s in all, and 2 s when run again with nothing changed.
- At first only some of the points along edges were tried, and the check of 551 walks used the same ones, so it did not notice
  that 28 % of walks to lakes and 16 % of those to forests were too long, by a median of 40 m and at most 520. Corrected in Phase 15.
- Walks against estimates (corrected), median and 90th percentile: green and forest 11 to 12 % and 68 to 73 % longer, lakes 9 % and 61 %,
  shops, schools and daycares 4 to 7 % and 43 to 47 %, health and pharmacies equal and 28 to 32 %.
- With the starting limits, points for a criterion fall by 1 to 6 on average, and change by more than 20 in 226 to 899
  hexagons, most for lakes. Another shop is the nearest in 879.
- The largest changes are across water: homes opposite Linnavuori have 5.2 km to its shop, not 1.5.
- No way was found to a service estimated to be within 5 km in 45 to 113 hexagons by kind. Some are farther than the
  engine looks, so their estimates are too short.

## Phase 15: Sports and swimming

Outcome: beaches, swimming halls, winter swimming places, outdoor gyms, jogging tracks and ski tracks on the map and, if wanted, in the score.

Status: built 2026-12-27. The design is in sections 6.5 and 6.7 of the spec.

- [x] P15-1 Dataset `sports` from Lipas, with municipalities around the study area for the score. Tests.
- [x] P15-2 Layer with a switch for each type, tracks as lines, and popups. In "About", the source with its date.
- [x] P15-3 Six criteria, unused at first, also in profiles saved before. Walks along streets to them, to any point of a track.
- [x] P15-4 Every point along edges and tracks is tried (see Phase 14), and nothing beyond the engine's reach is asked for.

Checked 2026-12-27:

- For a sample of 1,312 walks to green areas, forests, lakes, tracks, beaches and shops, trying every point that could be nearer
  gave none shorter by more than 10 m. `npm run engine` took 78 s in all with nothing to import.
- In the browser: layer, switches, popups of one place and of seven tracks at one spot, and adding criteria.
- Release 1.1.0 has packages for Windows and Linux with it. Both gave the same walks as the engine in Docker, for all hexagons.
  The one for Linux was made and tried in a container, not on a desktop.

## Phase 16: By bike and car

Outcome: what is nearby counts by any combination of walking, bike and car, the quickest of them, and destinations by bike too.

Status: built 2026-12-27. The design is in section 6.7 of the spec.

- [x] P16-1 Quickest way by bike and car from every residential hexagon to each kind of service, and by bike to nature, in `npm run engine`. Tests.
- [x] P16-2 "Travel by" for each nearby criterion, minutes in place of metres when more than walking counts, and allowances for the car.
- [x] P16-3 Bike as a third way to destinations, with its route on the map. Switches in place of the list of choices.
- [x] P16-4 The same in released packages, from 1.2.0 on.

Checked 2026-12-27 on the own engine, 8,582 hexagons:

- The run took 30 min, of which walks are about 1. With nothing changed it takes 2 s. Walks are the same as before.
- 100 hexagons compared with asking for every service and track point there is, 2,200 times: a slower search gave the same everywhere. The one
  in use differs from that in 1 of 2,500, a jogging track by car, by a minute.
- Tried and dropped: lower time limits, with which 34 to 41 of 2,500 were wrong, some by 15 minutes, and every fourth point of tracks, up to 8 minutes wrong.
- Median times, bike and car: grocery 14 and 6 minutes, school 10 and 5, health 26 and 10, swimming hall 31 and 13.
- In the browser: a profile saved before the phase, a destination by all three ways with its routes, combinations for a shop, a forest and a
  swimming hall, and the app without the new times.
- Release 1.2.0: both packages gave the same times as the engine in Docker, for all hexagons. The one for Linux was made and tried in a
  container, not on a desktop.

## Decisions needed from the user

| When | Decision |
|---|---|
| Before regular use of Phase 2 | Decided: the code is public under MIT at https://github.com/aharjajarvi/tampere-housing-map, as Transitous expects beyond light prototyping. The routing credit on the map links to it as contact information |
| Phase 3 | Ask the City of Tampere to confirm the land-cover layer's licence |
| Any time | Decided 2026-12-25: local trains M and R are drawn, with their stations, from the Digitraffic rail feed. Long-distance trains are not |
| Phase 4 | Decided 2026-12-25: archived postal-code rents are shown, marked with their last quarter |
| Phase 6 | Which listing sources to pursue beyond manual entry |
| Phase 7 | Decided 2026-12-25: areas without a price get a marked estimate, which can be switched off |
| Before P8-7 | Built as planned 2026-12-26: homes rated "no" lose their rank and go last. The alternative is that they keep it and are only faded |
| After trying Phase 13 | Whether new destinations leave out places over their limit from the start. Designed so (spec 6.10); saved profiles do not change either way |
