# Specification

Status: draft 1, 25 December 2026. Phases 0 to 5 are implemented.
Of the area score (FR-7, section 6.7), the panel, travel time, price,
closeness to nature and shops, and the best places are built.
Its interface is that of section 6.10 (FR-9).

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
- Everyday services: shops, daycares, schools, health centres and pharmacies (Phase 11).
- Sports: beaches, swimming halls, winter swimming, outdoor gyms, jogging and ski tracks (Phase 15).
- A package for Windows and one for Linux that run without installing anything (Phase 12).
- Area score (Phase 7): one figure per place that weighs travel times by public
  transport and car, closeness to nature and shops, and price.

**Later (Phase 6), designed for now**

- Housing ads as map markers, each annotated with travel time, green space and
  area price. See section 6.4 for how ads may enter the tool.

**Out of scope**

- Times by bike and car outside the area score (FR-7.3, FR-7.5): the map of reachable area is for public transport.
- Live or historical traffic.
- Automated scraping of listing sites.
- Multi-user features, accounts, public hosting.
- Mobile-first layout. The tool must be usable on a phone browser (with the map in
  view, 6.10) but is designed for a desktop screen.

## 3. Context

- Single user, running the tool locally on Windows 11 in a desktop browser. The package (6.9) is for others, who
  need not be developers.
- Installed and available to the developer: Node.js 22, npm 10, git, Docker, WSL.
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
| FR-1.6 | M | The interface is in Finnish and English. It follows the browser's language, or English when the browser prefers neither, until the user chooses one. |
| FR-1.7 | S | "About" in the left panel tells the version, how far the timetables reach, where each kind of data comes from, and its licences. |

### 4.2 Transit network (FR-2)

| ID | Pri | Requirement |
|---|---|---|
| FR-2.1 | M | Draw every line in the current Nysse timetable feed, and the local trains M and R, coloured by mode (tram, bus, train). |
| FR-2.2 | M | Draw every stop; stops appear from a zoom level where they do not clutter the map. |
| FR-2.3 | M | Selecting a stop shows its name, code, fare zone and the lines that serve it. |
| FR-2.4 | M | Selecting a line highlights its route and stops and dims the rest. |
| FR-2.5 | S | Filter lines by mode and by a list of line numbers. |
| FR-2.6 | S | Show the validity period of the loaded timetable feed. |
| FR-2.7 | S | A stop's timetable for a chosen date: every departure of the full day by hour, and for each line and all together the average interval in the morning, day, afternoon, evening and night, and the longest gap in the daytime. |
| FR-2.8 | S | The timetable starts on a usual weekday, and says so when the chosen day has clearly fewer or more departures than that weekday usually has. |

### 4.3 Travel-time coverage (FR-3)

| ID | Pri | Requirement |
|---|---|---|
| FR-3.1 | M | The user sets an origin by clicking the map. |
| FR-3.2 | M | The user picks a maximum travel time from 5 to 60 minutes in 5-minute steps. |
| FR-3.3 | M | The user picks a departure date and time. Any time of day is allowed, including night. Dates are limited to the feed's validity period. |
| FR-3.4 | M | The map shades the area reachable within the chosen time by public transport plus walking, including the area reachable by walking alone. |
| FR-3.5 | M | Changing the travel time re-shades the map without a new routing request. |
| FR-3.6 | S | Coverage is coloured by travel time on a continuous scale, or shown as one area. |
| FR-3.7 | S | "Arrive by" mode: the area from which the selected spot can be reached by the chosen time. |
| FR-3.8 | S | Departure-window mode: coverage based on several departures across a window, so a single lucky or unlucky minute does not distort the picture. Needs an engine of one's own. |
| FR-3.9 | S | Hovering a location shows its travel time and number of transfers. |
| FR-3.10 | C | Two origins at once (for example two workplaces), showing the area that satisfies both. |
| FR-3.11 | S | Lines show where the number of transfers changes, and labels how many each area needs. |

### 4.4 Green space (FR-4)

| ID | Pri | Requirement |
|---|---|---|
| FR-4.1 | M | Overlay showing green space inside the City of Tampere. |
| FR-4.2 | S | Green space for the rest of the study area from a region-wide source. |
| FR-4.3 | S | Named parks and recreation areas are identifiable by click. |
| FR-4.4 | C | Green share per hexagon: the part of its land that is forest, park, meadow, heath, rock or open bog, as a layer and in the hover box. |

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
| FR-6.2 | M | The user can add a listing by hand from an address, with a link and details if wanted, and edit any listing, in the table or in its details (FR-9.8). |
| FR-6.3 | S | The homes of a list can be exported to a CSV file for a spreadsheet, with the user's ratings and notes, and imported from one. Importing an edited export updates the homes. |
| FR-6.4 | S | Each listing shows its travel time to the current origin and its area price. |
| FR-6.5 | S | Filter listings by price, size and by being inside the current coverage area. Ranks stay as they are. |
| FR-6.7 | M | Homes for rent or for sale can be imported by pasting copied ads, and more added later. They stay in the browser. |
| FR-6.8 | M | Imported homes are ranked by the area score with their own price, in a list and on numbered markers. Hovering a marker shows the home, its rank and its points. |
| FR-6.9 | S | Homes can be kept in several named lists, of which one is shown at a time. Lists can be exported to a file and imported. |
| FR-6.10 | S | Each ranked home shows how its rank changes when any one weight is moved a step. |
| FR-6.11 | S | Each home can be rated yes, maybe or no, and has a free note. Both are kept, exported and imported with its list. Homes rated "no" are not ranked. The list, table and map can be filtered by rating. |
| FR-6.6 | C | Further sources (alert emails, a licensed feed) plug in without changes outside the listings module. |

### 4.7 Area score (FR-7, Phase 7)

| ID | Pri | Requirement |
|---|---|---|
| FR-7.1 | M | Colour every residential hexagon by a score from 0 to 100 that combines the criteria in use. |
| FR-7.2 | M | Up to four destinations, set by address or on the map (FR-9.5) and named by the user. Each counts by any combination of public transport, bike and car, each with weight and limits of its own; public transport also has an arrival time. Each has criteria of its own, so one can weigh more than another. |
| FR-7.3 | S | Travel time to a destination by bike, and by car with an adjustable allowance for traffic and parking. |
| FR-7.4 | M | Price criterion: sale price or rent per m² for a chosen dwelling type, averaged over three years. Where none is published, an estimate that is marked as one, which can be switched off. |
| FR-7.5 | S | Closeness criteria: nearest green area, nearest forest, nearest lake, nearest grocery shop, comprehensive school, daycare, health centre or hospital, and pharmacy; and beach, swimming hall, winter swimming place, outdoor gym, jogging track and ski track, all unused at first. Each counts by any combination of walking, bike and car, of which the quickest counts at each place; nature by walking and bike only. Walking alone at first. |
| FR-7.14 | S | Availability criterion: how many homes of the chosen type are sold or rented in the area. It can rule out areas with few. |
| FR-7.6 | M | Each criterion has an "ideal" and an "unacceptable" value, a weight from 1 to 5, and a switch that rules out places beyond the unacceptable value. All of them are adjustable in the app, and can be reset to the starting values. |
| FR-7.20 | S | Only the criteria in use are listed. Others are added from a dropdown, grouped by kind, and any can be removed; one that is added again has its former weight and limits. |
| FR-7.7 | M | Changing weights, values or switches updates the map without a new routing request. |
| FR-7.8 | M | Hovering shows the score and, for each criterion, its real value and points. |
| FR-7.9 | M | Places that lack a value for a criterion in use are drawn as "incomplete", say what is missing, and are not ranked. |
| FR-7.10 | S | A list of the ten best areas (FR-9.6); selecting one moves the map there. |
| FR-7.11 | S | Settings and destinations survive a reload. They stay in the browser and out of the page address. |
| FR-7.13 | S | "About" (FR-1.7) tells where each kind of data comes from, and whether it is on this computer or online. The panel tells when travel times come from the internet, and when a routing engine does not answer. |
| FR-7.16 | S | Destinations and criteria can be saved as named profiles and switched in the results. Profiles can be exported to a file and imported. |
| FR-7.17 | S | Each of the best places tells whether it stays one when any one weight is moved a step, or which criteria it depends on. |
| FR-7.18 | S | With an engine of one's own, selecting a place or home draws its trips by public transport, bike and car, and lists their legs; resting the pointer on one previews them. |
| FR-7.19 | S | The hover box tells the number of transfers to each destination and, with an engine of one's own, the lines used. |

### 4.8 Services (FR-8, Phase 11)

| ID | P | Requirement |
|---|---|---|
| FR-8.1 | S | A layer of grocery shops, daycares, comprehensive schools, upper secondary and other schools, health centres and hospitals, and pharmacies. Each type can be hidden. Off at first. |
| FR-8.2 | S | Selecting a place shows its name, type, address and web page as far as known, a school's grades and a daycare's evening or shift care, and offers it as the chosen place. |
| FR-8.3 | S | A layer of beaches, swimming halls, winter swimming places, outdoor gyms, jogging tracks and ski tracks. Each type can be hidden. |

### 4.9 Find places in one panel (FR-9, Phase 13)

Section 6.10 has the design. These took the place of FR-7.12 and FR-7.15.

| ID | Pri | Requirement |
|---|---|---|
| FR-9.1 | M | Find places takes the place of the left panel and shows one view at a time: results, details of a home or area, or what matters. Closed, the rest of the interface looks as it does without it. |
| FR-9.2 | M | The results begin with a short summary of what counts, followed by the homes or areas. Import and export do not come before them, and filters are folded away until asked for. |
| FR-9.3 | M | Selecting a home or area shows its details at full height, with ways back to the results and on to the previous and next one. |
| FR-9.4 | M | Each criterion in use takes one card with its weight from 1 to 5. Its limits and other settings open on request, and their names tell what they do. |
| FR-9.5 | S | A destination can be set by searching for an address, with an engine of one's own, or by a click on the map. |
| FR-9.6 | S | Each postal area is at most once among the ten best areas, by its best place. The list can be limited to Tampere. |
| FR-9.7 | S | Without a destination, the results ask for one first. The question can be passed over. |
| FR-9.8 | M | Homes are edited directly in the table's cells, and added there, without opening a home first. Scores follow at once and rows stay in place. All facts of a home can also be edited in its details. |
| FR-9.9 | S | Removing, editing, importing and resetting can be undone once. |
| FR-9.10 | S | There is no general menu: each control is where it is used, and the profile can be switched in the results. |
| FR-9.11 | S | In narrow windows the panel is a sheet at the bottom, and the map stays in view above it. |
| FR-9.12 | S | A routing engine that does not answer is reported in every view. |

## 5. Non-functional requirements

- **Local-first.** Runs with `npm run dev`. No account, no server to deploy.
- **Usable without developer tools.** On Windows 10 (version 1803) or newer, 64-bit, the package (6.9) starts with a
  double-click; on 64-bit Linux (x86-64), from the file manager or a terminal. It needs no installation, administrator
  rights, Docker or Node.js.
- **Responsiveness.** Slider changes re-shade within 100 ms. A new origin or
  departure shows coverage within 3 s on a normal connection.
- **Fast scoring.** Changing a weight or value, or editing a home, updates the score within 200 ms.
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
                                                      local storage (settings, homes)
```

There is no backend in Phases 0 to 4. Phase 5 adds a local routing engine in
Docker, which the browser calls through the same `RoutingProvider` interface. In the package
(6.9) the engine runs without Docker and also serves the app's files.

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
   is the Phase 5 setup. The same class serves both. `createRoutingProvider` tells them
   apart by the address: the hosted service gets one request at a time, and a server of
   one's own is asked for changes along streets (`useRoutedTransfers`), without which it
   misses walks between nearby stops.
2. `FixtureProvider`: returns a recorded response, for tests and offline work. It
   ignores the origin and time.

Observed response shape (25 Dec 2026): `{ one, all: [{ place, duration, k }] }`,
where `duration` is in whole minutes and `k` is the number of connections used (0
for walking only, otherwise transfers are `k - 1`). The
provider converts to the project's units (seconds, `[lon, lat]`; see the
conventions in `AGENTS.md`).

A date outside the engine's timetable is not an error: only stops within walking
distance come back. The UI must therefore limit dates itself (FR-3.3).

**Single trips** (`TripProvider`, built 26 December 2026). `one-to-all` gives times but no routes, so
the trip behind a time is a request of its own, to the engine's `plan`:

```ts
interface TripQuery {
  origin: LonLat;
  destination: LonLat;
  arriveBy: Date;
  maxMinutes: number; // trips that leave longer before arriveBy do not count
}

interface TripProvider {
  readonly attribution: string;
  /** The last trip that arrives in time; null when there is none. */
  trip(query: TripQuery, signal?: AbortSignal): Promise<Trip | null>;
}
```

`createTripProvider` returns null for the hosted service: every place looked at is a request, which
does not suit its daily limit, and positions of homes should not leave the computer. Walks to the
first stop may take 30 minutes, not the engine's default 15, because walks that the score
estimates as shorter can be longer along the streets.

**Walks.** `WalkProvider.walkTimes` gives the seconds on foot from one place to many, along streets
(`MotisWalkProvider`, `one-to-many`). `createWalkProvider` returns null for the hosted service, like
for trips; what the walks are used for is in 6.3.

**By bike and car.** `StreetProvider`, one for each vehicle: `times` from many places to one, and `route` for a single way,
asked from the engine's `plan`. Without `arriveBy` its time equals the one from `times` exactly, for all of 200 hexagons tried by car.

### 6.3 Coverage computation

The origin is set by clicking a spot with no line or stop under it, with "Choose
this stop" in a stop's popup, or by dragging the marker anywhere. A click that
closes a popup does not move the origin, unless the popup has moved out of view.
Opening or closing Find places closes the popup.

Done in the browser, from the provider's stop list.

1. Request reachable stops once per origin and departure, with `maxMinutes` set
   to the slider maximum (60).
2. Cover the area around the origin and the reached stops with H3 hexagon cells
   (resolution 9 to start; tune in Phase 2).
3. For each cell centre, travel time is the minimum of:
   - walking directly from the origin, and
   - for each reached stop within walking range, the stop's duration plus the
     walk from that stop to the cell.
4. Walking time follows streets, with an engine of one's own (below). Otherwise it is
   straight-line distance times a detour factor of 1.3, at 1.4 m/s, and the walk after the
   last stop is capped at 15 minutes.
5. Cells whose time is at or below the selected limit are shaded. Each cell keeps
   its time, so the slider (FR-3.5) and colours (FR-3.6) need no new request.

**Walks along streets** (`src/coverage/walks.ts`, P5-4). Walks do not depend on the time of day, so
those between stops and cells are worked out once, by `npm run engine` (6.8), and kept in
`transit/walks.json`. The walks from the chosen place itself are asked from the engine, once per place.
Both are at the engine's own speed, about 1.2 m/s, which its stop times and trips have too. The walk
after the last stop is capped at 20 minutes: at that speed, ways that were estimated at 15 take about 17.
Cells without a way have no time. A cell within 500 m of a stop whose centre has no street
gets the middle time of seven points in it (24 of 3,670 residential hexagons near stops had none).
A stop that is not in the file, and a place away from all streets, fall back to the estimate. Without
the file everything does, and the panel says so. The score (6.7) uses the same walks.

MOTIS can also give times to every cell in one request (`one-to-many-intermodal`), but that took 6 to
15 s for one departure of an hour from Keskustori. With stored walks it takes about 0.1 s.

Lakes are kept unshaded by layer order: the base map's water is moved above its
land cover, and the shading is drawn just below the water. Shading therefore ends
at the shoreline rather than at cell edges. Cells in water still carry a time, so
anything that reads times by position must check for water itself. With a base map
that lacks these layers (`baseMap` in `src/config.ts`), lakes would be shaded.

Requests: changes within 300 ms are merged, a superseded request is cancelled, and
the last 30 results are kept in memory by origin and departure. `QueuedProvider` sends
requests to the hosted service one at a time, since it refuses some that arrive together. A request that
fails or takes over 15 s shows an error with a retry button. Shading for the
previous departure is removed as soon as a new one starts loading.

With "arrive by", the engine searches backwards and the same sums give the time
from each cell to the origin.

Cells are coloured on a continuous scale from light yellow (near) through orange and pink to
blue-violet (`src/coverage/gradient.ts`), after the look of time2reach, but darkest far away because
the base map is light. The scale always spans from the place to the chosen limit, so a colour means
another time when the limit changes; the legend marks the minutes. Colours can be turned off to
show one area.

Transfer boundaries (FR-3.11, `src/coverage/transfers.ts`) are the cell edges between areas whose
fastest trips need a different number of transfers; walking all the way counts as none. Each area of
at least 6 cells is labelled at the cell farthest from its edge. They follow the limit, are drawn
above roads and below names, and can be turned off. They describe the fastest trip only: a slightly
slower one may need fewer transfers.

The hover read-out gives the time to the cell under
the pointer, rounded up to minutes, with the number of transfers. It covers the
full 60 minutes whatever the slider says, and is hidden over water.

`addCoverage` returns `travelTimeAt(position)`, for annotating and filtering listings. It also tells the
state of the times, as a missing time means "too far" only when they are ready, and calls back
when the times or the settings change.

Departure dates run from today to the end of the loaded feed; the default is 08:00
on the next weekday that is not a public holiday.

The parameters in steps 2 and 4 live in one configuration module.

**Departure-window mode** (FR-3.8, `src/coverage/typical.ts`), "Typical time over an hour", repeats steps 1 to
4 for 13 departures, five minutes apart, in the hour from the chosen time, or for arrivals in the
hour before it. Each cell gets the median time, waits included, with the transfers of that trip. A
departure that does not reach the cell counts as the slowest, so a cell that most of them miss
is not shaded. It needs a self-hosted engine, because it multiplies the request count; on
the hosted service the choice is off.

**Two places** (FR-3.10, `Origins` in `src/origin.ts`, `src/coverage/both.ts`). "Add a second place" makes the next
click set another place. Each place has its own times, for the same departure. What is shaded is within
the limit of both: a cell has the longer of the two times and the larger of the two numbers of
transfers. The hover box tells both times. A click moves the first place, both markers can be dragged, and
when the first place is removed the second takes over. The price trend follows the first. Both are in the
bookmarkable address.

### 6.4 Listings: `src/listings/`

Nothing outside `src/listings/` may depend on where a home's ad came from. The types are in
`src/listings/types.ts`: an `Ad` is what an ad says, a `Listing` is a saved one with an id,
a position and how well that is known.

```ts
interface AdReader {
  readonly id: string;
  read(text: string, html: string): Ad[]; // empty when nothing looks like an ad
}
```

Permitted ways for listing data to enter:

1. **Text the user has copied** from a results page and pasted (built: `vuokraovi.ts`,
   `oikotie.ts`, `etuovi.ts`).
2. **Manual entry** by the user (FR-6.2; built: `fields.ts`, `table.ts`, `editor.ts`).
3. **File import** of JSON or CSV the user has prepared (FR-6.3; built: `csvFile.ts`).
4. **The user's own alert emails**, parsed from files the user exports.
5. **A licensed feed or API**, if a listing site grants access.

Each new way is one more `AdReader`, or, if it is not text, a module that hands `Ad`s to
`mergeAds`. Automated fetching of listing-site pages is not permitted (see `AGENTS.md`). Terms
of a site can also limit what its users collect by hand (see `DATA_SOURCES.md`); keeping
to them is up to the user.

**Reading copied text.** In a Vuokraovi ad one line has the form "Kerrostalo | 2h + k + s"; the
address follows it, and rent, size and year follow their labels. In an Oikotie ad the address
is the line before the rent ("845 € / kk") or the sale price ("99 000 €"); it tells the floor, but
not the layout or when the home comes free. In an Etuovi ad the address is the line before the
type of building ("Kerrostalo, 1966"), and the price comes after it. Text from all of them can be
pasted at once. Names of landlords, sellers and agents are in the text but are not kept. If the browser put
formatted text on the clipboard too, links to the ads are taken from it by address; this has
been tested only with made-up pages.

**Adding more.** Pasting again adds to the list. With links, an ad with the same link is the
same home. Otherwise it is only when street address, municipality, size and rent all match, and
layout and floor do not differ: two alike flats in one building are often on different pages,
and must not become one. Rents are compared in whole euros, as Oikotie rounds them, and
districts not at all, as sites name them differently. The merged home keeps what either ad tells;
of 24 Oikotie ads tried, 17 were found among 50 Vuokraovi ones. So a home whose
rent or price has changed is added again. A floor written "4" is the same as "4/5". Of 24
Oikotie sale ads tried, 9 were found among 18 Etuovi ones.

**Editing by hand** (`fields.ts`). The table and the details have the same fields, with the same rules (6.10). Only the street
is needed. A link is kept but never opened, and must start with `https://`. Numbers may have a comma or a point and at most
two decimals; "99.000" is refused, as it can mean two things. An emptied field clears the value, one left alone keeps it
exactly, and a changed address is looked up again. Pasting the ad later can bring its own details back, or add the home again
if its price or size was changed and there is no link; the details say so.

**CSV files** (`csvFile.ts`). An export has one row for each home of the list, rated "no" or not, with
the columns `address, kind, price, area_m2, rooms, layout, floor, floors, type, built, free, rating, note,
url, latitude, longitude, position, first_seen, last_seen, source, id`. Scores are left out, as they depend on
the criteria. Where the browser's language writes decimals with a comma, so does the file, with semicolons
between columns, as Excel expects there. The floor has two columns because spreadsheets turn "2/5" into a
date, and text that starts like a formula gets an apostrophe in front, as part of it comes from ads.

An import needs only the column `address`, in any order and with commas, semicolons or tabs. It adds to the list
in use. A home is the same as a saved one by its `id`, or else as copied ads are (above). The file then
wins, and an empty value clears the saved one only when the `id` matched. Before ratings or notes that
are there already are replaced, the app asks; they can be kept and the rest imported. Homes whose address
changed, or that have no position, are looked up. Rows without an address and values that make no sense are
left out and counted.

**Right of occupancy.** Pages of homes for sale also have right-of-occupancy homes
(*asumisoikeus*), whose ads give only the payment for moving in: 19 700 to 48 600 € in those tried,
against 92 000 € and up for the rest. Taken for a price, it would put them first. Copied text does
not reliably say what they are, so flats, terraced and semi-detached homes under 800 €/m² are taken
for them (`isRightOfOccupancy` in `rank.ts`). They have no price per m², so they get no rank
while the price criterion is on, and are marked "probably right of occupancy". In those tried they
cost at most 700 €/m², and the others at least 1 240.

**Finding addresses.** `Geocoder` has one implementation, which asks the user's own MOTIS
engine (`geocoding: true` in its config). Addresses are never sent to the hosted service;
without an engine of one's own the user sets each home on the map. The search returns names that
only look alike, so street and municipality must match exactly. Of 45 addresses tried, 41 were
found to the building and 4 only as a street, where the home is put at the street's middle
and marked "street only". The user can move any home.

**Ranking.** Homes are scored by the criteria of 6.7, with two changes: the home's own price
per m² takes the place of the area's, whose average for homes with as many rooms is shown
beside it, and availability is left out. Travel times and walks are those of the residential hexagon the home is in, or one
within two hexagons of it. Homes are ranked only while the score is set to the same kind of price;
importing homes of the other kind only switches it to that kind. Equal whole scores share a rank.

Next to a rank is its range, for example "2 (1–4)": the best and worst rank when one weight at a
time is moved a step (`rankRanges` in `src/score/stability.ts`; see "Does the ranking hold?" in 6.7).

**Ratings and notes** (`verdict.ts`). A rating is yes, maybe, no or none, and a note has at most
2,000 characters. Neither changes the score. A home rated "no" loses its rank, goes last and
is faded, and the others move up; it is kept, so that pasting its ad again does not bring it
back as new. The details are drawn anew whenever scores change, but the note's field stays in
place, and saving a note redraws nothing, so that typing and the click after it are never
lost. The filter by rating lasts for the visit, and shows all homes again when new ones are
added. Notes are in exported files, which the app says where files are exported.

**Filters** (`filters.ts`). Next to the rating are limits for price and size, and "within reach": the time from the
place, departure and slider of the travel-time map (6.3), with two places the longer time. They
apply to the list, the table and the markers, last for the visit like the rating's, and change no rank. Sale prices
and rents have limits of their own; the fields show those of the kind being scored. A home that lacks a value
asked for stays in view, and the app tells how many do. The payment for a right of occupancy does not count
as a price. While travel times are loading or missing, "within reach" hides nothing.

**Table.** All homes over the map (`table.ts`, 6.10): their facts in fields, or what follows from them: rank, difference from the area's
average, a column for each criterion in use, and the travel time from the chosen place when there is one. Any column sorts; unknown values go last. The average is of non-subsidised
homes (*vapaarahoitteiset*), or an estimate, and the ads do not say which kind they are.

The table is as wide as its columns need, up to the width of the window.

**Storage.** Homes are kept in the browser's local storage and not in the page address. A
hundred homes take about 40 kB. They leave the browser only in files the user exports.

**Lists and profiles.** Homes are kept in named lists, and the settings of the score in named
profiles (`Shelf` in `src/shelf.ts`, controls in `src/switcher.ts`). One of each is in use, and every
change is saved to it at once, so there is nothing unsaved to lose when switching. A new profile
starts as a copy of the one in use, a new list empty. Names are unique; the last one cannot be
deleted. The two are independent: any list can be ranked by any profile. What was saved before
there were names becomes "My homes" and "My profile". Travel times by public transport that
are already known are kept for the visit, so switching back sends no requests.

One or all can be exported as JSON: `app`, `version`, and `profiles` or `homeLists`, each an array of
`name` and `content`. An imported file is untrusted: its content passes the same checks as what is
read from storage. Import adds, and never overwrites; an entry with the same name and content is
skipped. A file of profiles tells where the user's destinations are, which the app says.

### 6.5 Data pipeline

TypeScript scripts under `pipeline/`, one per dataset, each with two steps:
`fetch` (download to `data/raw/`, skipped when the remote file is unchanged, or for
seven days if the server cannot tell) and
`build` (write `data/processed/`). A top-level command runs all of them.

The green share (FR-4.4, `pipeline/score/greenShare.ts`) counts the 20 m pixels of Corine 2024 by hexagon, with the
classes of the score's green criterion (6.7) but without its size limit. Water is left out of both
sides of the fraction, so a shore is not less green for its lake. Fields and gardens in housing areas do
not count. Hexagons outside the postal areas of the study area, or with less than a tenth of land, have none.

**Services** (FR-8, `pipeline/services/`). Inside Tampere, daycares and comprehensive schools come from the city's own
layers and nothing of those types from OpenStreetMap, which lacks many (`DATA_SOURCES.md` has the comparison).
Everything else is from OpenStreetMap, with the grocery shops of the score (6.7). Its schools rarely tell their level, so the
name does: "koulu" without "lukio", "ammatti-", "Tredu", "opisto" or "konservatorio" is comprehensive. Of clinics, only those
whose name says health centre ("terveysasema", "terveyskeskus", "lähiasema") or emergency ("päivystys") are kept; the rest are
departments of hospitals and private clinics. Places outside the study area's postal areas are left out, and one of the same type
and name within 200 m counts as the same. Links are kept only when they start with `http://` or `https://`. In the app (`src/services/`) places
appear from zoom level 12, overlap rather than disappear, and have an icon of their own as well as a colour. Which types are hidden is
not saved. The nearest ones also count in the score (6.7).

**Sports** (FR-8.3, `pipeline/sports/`). From Lipas, the national register of sports facilities: public beaches and smaller swimming
places as one type, swimming halls, winter swimming places, outdoor gyms, jogging tracks and ski tracks. Only those in use count, not
closed, planned or doubtful ones. Municipalities around the study area are fetched too, for the score. A download with pages
missing is an error. In the app (`src/sports/`) tracks are drawn from zoom level 10, jogging and ski tracks side by side, as many share a
route, and places from level 12. A click tells of every track at that spot. Off at first.

**What Lipas has but the app does not use** (looked at 2026-12-27): fitness centres, which are seldom updated; ball and ice-skating
fields, many of them kept for schools; neighbourhood parks, none of them in Tampere.

Rules: coordinates leave the pipeline as WGS84; every output is listed in
`data/processed/manifest.json` with its source URL, fetch time, and attribution.

### 6.6 Layer registry

Each overlay is a module that registers itself with: id, label, attribution,
MapLibre sources and layers, an optional legend, an optional click handler, and an
optional base map layer to be drawn below, which single layers can override.
Panel opacity multiplies the layer's own opacity, so that property must be a
number or an expression that does not use `zoom`.
The layer panel is generated from the registry. Adding an overlay, including
listings later, means adding one module.

Overlays are drawn in registration order: region-wide land cover, green cover,
housing prices, area score, parks, reachable area, lines, stops. A click goes to the topmost clickable overlay only. Area overlays are drawn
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

A stop's popup opens its timetable (FR-2.7, `src/transit/timetable.ts` and `timetableDialog.ts`),
read from a file of its own and not from the routing engine, so it works without one. A day runs from
midnight to midnight, and a trip that the feed counts to the evening before is shown on its own date.
Seconds are dropped. Lines can be switched off to see how often the rest run together. An interval is the
length of the part of the day divided by its departures; over an hour, the number of departures is shown
instead. The longest gap is that between 6 and 22, both ends included. A day is usual when its departures
are within 10 % of the most common number for that weekday in the feed (FR-2.8): on 28 December 2026
Keskustori C has 185 departures, on most Mondays 257. Stations list only the local trains M and R.

Bookmarks (FR-1.4): the map view, chosen place, travel-time limit, date and time,
direction, colouring, transfer boundaries and visible layers are kept after `#` in the address, which
browsers do not send to servers. Malformed parts are ignored, and a date that is
no longer available falls back to the default. Transit filters, price selections,
the dwelling size and layer opacity are not kept. See `src/urlState.ts`.

`data/processed/` is Vite's public directory: its files are served at the site
root and copied into production builds.

**The left panel** has three sections, travel time, layers and public transport, of
which one is open at a time. A layer's opacity, legend and selectors fold away too, one
layer at a time, and unfold when it is switched on. Everything wraps to the panel's width,
so it never scrolls sideways; in low windows it can still scroll up and down.

**Language** (FR-1.6, `src/language.ts`). The first of the browser's preferred languages that is Finnish or
English is used, else English. A choice made in the menu goes before it and is kept in local storage; "As in the browser"
removes it. A change reloads the page, so modules can read their texts once; the address keeps the
map view, places and settings. All texts are in `src/strings/`, one file per language, and the Finnish one has the type
of the English one, so that none can be missing. The language also sets how numbers and dates are written, the
names of MapLibre's controls, the credits, and Finnish instead of English names on the base map. Not translated: names in the
data, columns of CSV files, names the user has given or that were given when a first profile, list or destination was made, and
messages in the console. Whether a CSV file has decimal commas follows the browser, not this choice.

**About** (FR-1.7, `src/about.ts`). A box opened from below the language choice: the version, the last day of the timetables, the sources
with whether each is on this computer, their licences, and links to the source code and its releases. In the package it also tells that
only the region's streets are known. The credits on the map stay there. The app never checks for a newer version itself, as
that would tell GitHub of every use.

### 6.7 Area score

Status: built (25 December 2026).

**Why a weighted score and not a ratio.** A ratio such as euros per minute saved
lets one extreme value win: a very cheap place far away beats every balanced one.
It also cannot take in more than two criteria. A weighted average with limits can,
and shows why a place did well.

**Where it is computed.** On the coverage grid (H3 resolution 9, hexagons with edges
of about 200 m), in the browser. Only hexagons with homes take part, so that forests
and lakes do not win. A hexagon counts as residential when at least 5 % of it is
Corine class 1111 (blocks of flats) or 1121 (small houses). That leaves 8,582 of about
83,600 hexagons in the study area.

**Values per hexagon**

| Criterion | Value | Source | Missing when |
|---|---|---|---|
| Public transport to a destination | Minutes of the best trip that arrives in the hour before the set time on the chosen day, without the wait after it | `computeTravelTimes` with `arriveBy`, 21 routing requests per destination, 7 on the hosted service | Never: over 90 minutes gives no points |
| Car to a destination | Minutes, times the traffic allowance, plus parking | Self-hosted MOTIS `one-to-many` | The engine finds no road nearby |
| Bike to a destination | Minutes | The same | The same |
| Green | Metres to the nearest green area of at least 2 ha | Corine: parks, forest, sparse woodland, meadow, heath, rock, open bog; not fields, golf courses, holiday homes, clear-cuts, power lines, reed beds or peat works | Never |
| Forest | Metres to the nearest connected forest of at least 20 ha | Corine classes 311x, 312x and 313x | Never |
| Lake | Metres to the nearest lake of at least 5 ha | Corine class 5121 | Never |
| Grocery | Metres to the nearest grocery shop, shown with its name | OpenStreetMap, `shop=supermarket` or `convenience`, without duty-free shops and kiosks | Never |
| School, daycare, health, pharmacy | Metres to the nearest one, shown with its name | The places of the services layer (6.5) and those beyond the study area's edge | Never, but the nearest daycare outside Tampere may be missing |
| Beach, swimming hall, winter swimming, outdoor gym | Metres to the nearest one, shown with its name | Lipas (6.5), also beyond the study area's edge | Never |
| Jogging track, ski track | Metres to the nearest point of a track, shown with its name | Lipas; points at most 50 m apart along each track | Never |
| Price | Euros per m² | `sale.json` or `rent.json` for the hexagon's postal area, else an estimate | Only with estimates switched off, where none was published in the last three years of the table, 2023 to 2025 now |
| Availability | Sales a year, averaged over the same three years, or tenancies in a typical quarter | The same tables | Never: no number counts as none |

Distances are walks from the hexagon's centre, rounded to 10 m. `npm run data` estimates them: straight
lines times the walking detour factor (6.3). With an engine of one's own, `npm run engine` (6.8) works
out walks along streets, and the app puts them in place of the estimates when it loads
(`src/score/walks.ts`). Green areas and lakes are connected
patches of 20 m land-cover pixels, cut at the edge of the study area. Small lakes and
parks below the size limits do not count, and rivers are not lakes. Specialist food shops
do count: they stand next to ordinary ones, and telling them apart from village shops
needs guesses.

**Walks along streets to what is nearby** (`pipeline/engine/nearby.ts`, Phase 14).

- Services are where the source has them. For green areas, forests and lakes, which have no entrances in the data,
  every 20 m pixel along their edges is tried, and for tracks a point every 50 m. Trying fewer of them made up to a third of
  the walks too long, at worst by hundreds of metres.
- Everything is tried that could be the nearest on foot, not only the nearest in a straight line: first
  within 2.5 times the straight line (at least 500 m), then within the length of the best walk found. So the shop shown
  can be another one than with estimates.
- The metres are the engine's time at its 1.2 m/s. Its time includes the way between a place and the nearest
  street, up to 250 m; its own `distance` does not.
- The estimate stays where the straight line is at most 100 m, as the engine goes by the nearest street even to what is
  next door; where no way is found; and beyond the engine's limit of 90 minutes, about 6.5 km. What is
  further away than that in a straight line is not asked for.
- "What matters" says which of the two is in use.

**By bike and car to what is nearby** (`pipeline/engine/rides.ts`, `src/score/nearby.ts`, Phase 16).

- For each criterion one chooses among walking, bike and car, and the quickest of the chosen counts at each place, with its
  name. The place reached can differ between them. At least one is always on.
- With walking alone the value and the limits are metres, as before. With anything else they are minutes, with limits of
  their own, so going back to walking brings the metres back. A walk counts at the engine's 1.2 m/s. By car the
  criterion has its own allowances for traffic and parking. Over 90 minutes there are no points.
- Nature has no car: a drive to the nearest forest says nothing about a home.
- The engine cycles at 15 km/h, uphill too: times are the same both ways. By car or bike a place counts from the nearest street
  within 250 m, so a beach further than that from a road is not found by car.
- Without `rides` in `score/walks.json`, from before Phase 16 or without an engine, only walking is offered, and other choices
  count as walking until there is an engine again.
- All times are worked out beforehand, so choices send nothing. Services are few, so each is asked about once for all hexagons.
  For tracks and nature each hexagon asks for the points around it, and again further away while something there could be
  quicker, going by the speed that nobody exceeds in a straight line. All points are tried: one every 200 m made
  drives up to 8 minutes too long.
- The engine compares `max` with a cost of its own, not with the time. A 9-minute drive over a restricted road was not found with
  a limit of 30 minutes. So the full 90 minutes are always asked for, but for the first look for tracks by car (50 minutes).
  A request then takes about as long whatever is asked in it, and the whole takes half an hour. It is done only when the engine's
  data, the services or the hexagons have changed.
- Five of the 8,582 hexagons have no way out by car within 250 m. They count as over 90 minutes from everything by car.

For rents the archived postal-code table is used, not the current one: the current
table has one figure for each of three large parts of Tampere and none elsewhere, so
it could hardly tell places apart.

**Prices and estimates.** A price is the average of the last three years of the table,
weighted by the number of sales or tenancies. This evens out single years, but it fills
few gaps: most areas without a price have none in any year, because Statistics Finland
withholds prices that rest on few sales. Two-room flats have a price for 3,434 of the 8,582
hexagons, and all years since 2020 together would give only 3,787. The gaps are
therefore estimated, by the first of these that works:

| Basis | How | Error, sale prices | Error, rents |
|---|---|---|---|
| Other dwelling types in the area | Their averages, times how the types usually compare | 6–11 % | 4 % |
| The municipality | Sales: its own average for flats or terraced houses (`municipal-sale.json`), times how postal areas usually compare with it. Rents: the average of its areas with a rent | 11–21 % | 6–10 % |
| The region | Median of all areas with a price | not tested | not tested |

Errors are medians over areas with a known price, estimated as if it were missing. One in
five was off by more than 14–29 % (first row, sales) or 22–35 % (second row, sales). Areas
that really lack a price are mostly in the countryside, where the municipality's average
probably is too high; for Teisko it is the city's 2,700 €/m². Estimates are rounded to
50 € or 0.5 €, and marked in the details, the hover box and the list of best places. The
housing price layer shows published prices only.

In points for the price, with the starting limits (measured 26 December 2026 in the same way), an
estimate for sales is off by a median of 5 to 16 points from other types, and 14 to 23 from the
municipality; one in five by more than 13 to 37, and 22 to 45. That can move a score more than a step of a
weight does. Rents are similar in points, as their limits are narrower.

**Availability.** It counts homes of the kind and type chosen for the price, in the whole
postal area, and stands in for listings until Phase 6. Sales show how many homes like that
come up; tenancies only how many are rented, not how many come free. Statistics Finland
withholds numbers of tenancies under 20, so those count as none; numbers of sales are
published however small. Detached houses are not known. With "rule out" on, areas below the
unacceptable value are greyed out. For two-room flats a minimum of 1 sale a year leaves 4,414
of the 8,582 hexagons, 5 leaves 3,295, and 20 leaves 2,629.

**From value to points.** Lower is better for every criterion except availability, where the
ideal value is above the unacceptable one and the same formula works in reverse:

```
points = 100 × clamp((unacceptable − value) / (unacceptable − ideal), 0, 1)
score  = Σ(weight × points) / Σ(weight)      over the criteria switched on
```

Travel times count in whole minutes, rounded up, as they are shown. A place beyond "unacceptable" gets 0 points, or is ruled out when the criterion's
switch is on. Example, with weights 3, 2 and 2:

| Criterion | Value | Ideal | Unacceptable | Points | Weight |
|---|---|---|---|---|---|
| Bus to work | 24 min | 15 | 45 | 70 | 3 |
| Lake | 600 m | 300 | 1,500 | 75 | 2 |
| Price | 3,400 €/m² | 2,000 | 4,000 | 30 | 2 |

The score is (210 + 150 + 60) / 7 = 60.

**Starting values** (all adjustable)

| Criterion | Ideal | Unacceptable | Weight |
|---|---|---|---|
| Public transport | 15 min | 45 min | 3 |
| Bike | 15 min | 40 min | 3 |
| Car | 10 min | 30 min | 3 |
| Green | 100 m | 500 m | 1 |
| Forest | 300 m | 1,500 m | 2 |
| Lake | 300 m | 2,000 m | 1 |
| Grocery | 400 m | 1,500 m | 2 |
| Comprehensive school (not used at first) | 500 m | 2,000 m | 2 |
| Daycare (not used at first) | 400 m | 1,500 m | 2 |
| Health centre or hospital (not used at first) | 1,000 m | 5,000 m | 1 |
| Pharmacy (not used at first) | 500 m | 2,500 m | 1 |
| Beach (not used at first) | 500 m | 3,000 m | 1 |
| Swimming hall, winter swimming (not used at first) | 1,000 m | 4,000 m | 1 |
| Outdoor gym (not used at first) | 400 m | 2,000 m | 1 |
| Jogging track, ski track (not used at first) | 300 m | 2,000 m | 1 |
| Price | 10th percentile of areas | 90th percentile | 3 |
| Availability, sales a year | 20 | 3 | 1 |
| Availability, tenancies | 100 | 20 | 1 |

Of what is nearby, in minutes when bike or car counts:

| Criterion | Ideal | Unacceptable |
|---|---|---|
| Green | 2 | 8 |
| Forest, grocery, daycare | 3 | 15 |
| Lake, jogging track, ski track | 3 | 20 |
| School, pharmacy, outdoor gym | 5 | 20 |
| Beach | 5 | 25 |
| Health, swimming hall, winter swimming | 10 | 30 |

They are guesses that suit cycling. By car nearly everything is close, so they tell places apart less.

**Services.** The four besides grocery shops start unused, also in profiles saved before there were any, so
no score changes until one is added. OpenStreetMap lacks many daycares outside Tampere: half of the
hexagons in Orivesi are more than 30 km from the nearest one it knows. The criterion's card says so, and so do the details
of places there with none within the ideal distance. Schools count whatever their grades, which are seldom known outside Tampere, and the nearest one need not
be the child's own. Upper secondary schools are left out: people go to a certain one, which is better set as a destination.

**Green areas and forests are rules of their own.** Half of the hexagons have some 2 ha patch
of trees within 60 m, so the green rule says little about real forests. A forest of 20 ha
gives room for walks: half of the hexagons have one within 130 m, but a tenth has more than
about 850 m to it. A large forest nearby counts under both rules, so green areas start with a
low weight. Roads and clearings split forests: the middle of Hervanta is 900 m from one that
counts. Bridging the gaps does not help: with 20 m gaps bridged, nearly all trees of the
region join into one forest of 380,000 ha, and every strip of trees would count.

Green areas are within 260 m of 90 % of the hexagons, so their limits are tight; wider ones
would give nearly every place full points.

Traffic allowance: 20 % extra; parking: 3 minutes, both to be adjusted by the user. The
20 % matches light traffic in three trips compared with Google Maps (see
`PLAN.md`); rush hour needs more. Parking is a guess. The switches that leave places out start off, except for a new
destination (6.10). "Ideal", "unacceptable" and "rule out" are the words of this section and the code; the app's are in 6.10.

**Public transport times.** The engine's time for one arrival includes the wait at the
destination until exactly that minute. A place whose train gets in 25 minutes early would
look 25 minutes farther. The score therefore takes the best trip that arrives within the
hour before the set time, from leaving home to getting there. A trip up to 3 minutes longer
than the shortest is preferred when it arrives later. The wait from then to the set time does
not affect the score; the details and the hover box show when the trip starts and ends. So a place with one
good train an hour can score the same as one with a tram every few minutes; only the wait
tells them apart.

Trips are found by asking for arrivals 0, 3, 6 … 60 minutes before the set time, 21 requests
per destination, on an engine of one's own. On the hosted service they are 9 minutes apart,
7 requests. A trip can look longer than it is by up to the step, and its wait as much
shorter. Over 90 minutes, the most a MOTIS server allows by default, there are no points.
The reachable area (6.3) still shows one departure or arrival, waits included.

The day is chosen in the panel, one for all destinations, within the timetable's validity.
It starts on the next weekday that is not a Finnish public holiday (Christmas Eve and
Midsummer Eve count as such), and returns to that when a chosen day has passed. School
holidays are not known. The calendar is the browser's own, which also decides the first day
of the week.

**Car times.** They have an interface of their own, apart from `RoutingProvider`, so that
public transport can stay on the hosted service and works when no local engine runs:

```ts
interface StreetTimesQuery {
  destination: LonLat;
  origins: readonly LonLat[]; // hexagon centres
  maxMinutes: number;
}

interface StreetProvider {
  readonly attribution: string;
  /** Seconds per origin, in order; null when no route was found within the limit. */
  times(query: StreetTimesQuery, signal?: AbortSignal): Promise<(number | null)[]>;
}
```

`MotisStreetProvider` implements it, for bike or car, with `one-to-many` on the engine in `routing-engine/`.
The hosted service answers car queries too, but MOTIS accepts 128 places per request by
default, so thousands of hexagons would take dozens of requests, which goes against the
rule on bulk use. Car times are therefore offered only when `VITE_CAR_ROUTING_BASE_URL`
is set. Otherwise the car option is shown as unavailable, with the reason. When the
engine does not answer, the panel says so and offers to try again; scores return when
the car is switched off.

Minutes = drive × (1 + traffic allowance), rounded up, plus parking. Each destination has
its own allowances. They change scores without a request, because the drive itself is
kept. Drives do not depend on the time of day. One request per destination covers every
residential hexagon, up to a drive of 90 minutes; longer ones get no points.

The engine does not say why a time is missing. If a hexagon within two steps is reached
in under 85 minutes, the drive is not too long: the hexagon's centre is by a private or
cut-off road. A second request then tries seven points spread over each such hexagon and
takes the middle time. Those still without one are incomplete. To Keskustori that leaves
6 of 8,582 (counted when the limit was 60 minutes).

**Its own panel.** It takes the place of the left one, and the map beside it stays in use, because the point of moving a slider
is to see the map change. Section 6.10 describes it. A few rules of what it holds:

- A line at the end of "What matters" tells when travel times are asked online or an engine does not answer; otherwise it is hidden.
  Every source, with where it is and its date (`src/score/sources.ts`), is listed in "About" (6.6).
- A destination counts by any combination of public transport, bike and car; with none it is not counted. Only the weight, limits and
  allowances of those chosen show, and the arrival time only for public transport. A new one starts with public transport only.
- To buy or rent, and the dwelling type, are set for both price and availability; a change sets that choice's own starting limits.
- "Reset to starting values" keeps the destinations.

An unacceptable value must be higher than the ideal one; otherwise the field is marked
and the last valid values stay in use.

Opening the panel shows the score and hides housing prices, the green share and the reachable area,
whose colours would mix with it; closing it brings back what was visible before. While
it is open, a click on the map keeps that hexagon's points in view in the panel, and
does not move the chosen place. Clicks on lines, stops and parks work as usual.

**On the map.** One overlay, drawn just above housing prices (6.6).
It is switched by its panel and is not in the layer list. Colours go by rank, not by
fixed scores: the darkest marks the best 3 % of the ranked places, the next ones the best
10, 20, 35 and 60 %. With equal classes, one colour covered most of the city. While travel
times load, or if they fail, no scores are drawn. Ruled-out places are grey and incomplete
ones hatched. The palette must differ from those of prices and travel times.

**Hover box.** A card with the area, its score and colour, and how it ranks ("Top 4 %", or "Bottom 10 %" in the lower half),
then one line per criterion in use: a short name, a bar for its points from 0 to 100, and
the value. The order is always that of the panel, so that places can be compared by shape. All
bars have one colour, since their length says it. A missing value has a dashed, empty bar;
a value that rules the place out is in the warning colour.
Below the shop's distance is its name. Below the availability of homes to buy is
the number of sales over the three years. "≈" marks estimated prices.
Where they come from, and other details, are in the panel after a click, below the same bars (`src/score/card.ts`).

**Best areas.** Each postal area is ranked by its best hexagon, and the ten best are listed (`src/score/best.ts`), in Tampere only or in the whole region.

**Does the ranking hold?** Weights are matters of taste, so a rank that hangs on one of them means
little. Every weight in use is moved one step down and one up, one at a time, within 1 to 5;
limits, switches and values stay. A best area is "steady" when it is among the ten
every time. Otherwise its details name the criteria that move it out. One criterion
alone gives no verdict, as its weight changes nothing. Points are known already, so nothing
is assessed anew: 28 tries over all hexagons, with four destinations by public transport and car, take about
0.1 s, and start only when settings have rested for 0.15 s. A change of 20 %, tried first, made
nearly everything look steady. Estimated prices get no try of their own although they can be further off
(above): few of the best 3 % of places have one, 4 to 9 % when tried, and those are marked
with "≈".

**The trip behind a time.** Shown for the selected place or home, for each destination that counts by public
transport, on an engine of one's own (`src/score/trips.ts`). The arrival asked for is the set time less
the wait, so that the trip is the one that was scored. For a home the trip starts at the home, while
its score is that of its hexagon. Lines have the colour of their mode, and walks are dashed. Drives to
destinations that count by car are orange and rides by bike teal, each drawn a little to its own side, so that all show on a shared street.
Previews start when the pointer has rested for 0.2 s, and are not kept waiting: leaving
the place cancels them. Trips are kept for the visit.

Trips have the colours of the timetable's lines, among which they were hard to see. While any is drawn, those
lines fade (`setFaded` in the layer registry), and during a preview so do the trips of the selected place. The
hover box is put where it covers least of the previewed trips, and not under the menu (`placeBox` in `src/readout.ts`).
It tells the number of transfers from the scored trip at once, and from the drawn one, with its lines, when that is there.

A trip can be longer than its scored time, mostly because a home is not in the middle of its
hexagon. When it is by more than 3 minutes, the details say so. From the middle of about 100 hexagons each, that was 3 to
Keskustori and none to Hervanta (26 December 2026). With walks estimated from straight lines it was 12 and 7.
For 2 and 4, no trip was found.

**Code.** `src/score/` holds the overlay. A criterion is a module that turns a hexagon
into a value or null, so new ones can be added alone; scoring itself is a pure
function with tests. `scoreHome(position, price)` scores a listing with its own price in place
of the area's (6.4).

**Storage and privacy.** Destinations may be a home or workplace, so they are kept in
the browser's local storage and not in the bookmarkable address (FR-1.4). Their
positions are sent to the routing service, as the chosen place already is, unless only
the car is on: those go to the local engine.

### 6.8 Renewing the routing engine's data

`npm run engine` (`pipeline/engine/`, P5-3) keeps an engine of one's own in step with the timetables:

1. Download the Nysse and rail timetables if they changed, by the same rules as `npm run data`.
2. Compare the inputs with those of the last import, kept in `motis-data/imported.json`: the two
   timetables, the settings, the compose file (which names the version) and the street map. When
   nothing changed, only make sure that the engine runs, and stop here.
3. Rebuild the timetable files of the app, so that the dates on offer match the engine's.
4. Stop the engine, import, and start it again. Travel times are not available meanwhile, up to a minute
   and a half: the import writes over files that a running engine reads.
5. Check that at least 500 stops are within an hour of Keskustori on a weekday morning.
6. Work out the walks from every stop (6.3), and from every residential hexagon to services, green areas,
   forests and lakes (6.7). The second takes a minute and a half. Then record the inputs.

The walks of 6.7 are also renewed when only the hexagons or services have changed since, without an import. They need
what `npm run data` downloads; without it they are skipped, and the estimates stay.

A run that fails is not recorded, so the next one starts over. `npm run engine -- --force` imports in any
case. The street map is not downloaded, but a newer one put in its place counts as a change. `npm run data`
tells when the engine has fallen behind.

### 6.9 Packages for Windows and Linux

`npm run package` (`pipeline/package/`, Phase 12) makes `release/tampere-housing-map-<version>-windows.zip` on Windows and
`release/tampere-housing-map-<version>-linux.tar.xz` on Linux: a folder to extract and start. Each is made on the system it is for,
because MOTIS on Windows does not read data imported on Linux
(tried 2026-12-26: "invalid static version"). It does not need Docker, and leaves an engine in Docker and
`data/processed/` as they are.

| In the folder | What it is |
|---|---|
| `Start.cmd` (Windows), `start.sh` (Linux) | Starts the engine and opens the browser |
| `README.txt`, `LICENCES.txt` | Instructions in Finnish and English; licences and credits |
| `app/` | The production build, with the data of `data/processed/` |
| `engine/` | MOTIS for the same system and its imported data |

**Making it.**

1. Use the timetables and street map already downloaded; `npm run data` renews them first. This way the
   timetables match the rest of `data/processed/`.
2. Download MOTIS, in the version of `compose.yaml`, to `motis-data/download/`. Its SHA-256 must be the one written in the code.
3. Build the app with `VITE_ROUTING_BASE_URL` and `VITE_CAR_ROUTING_BASE_URL` set to `/`: the address the page itself came from.
4. Cut the region out of the street map (`clip.ts`): the study area and about 15 km around it. Ways that touch it are kept
   whole, and so are outlines of areas. The engine in Docker keeps the whole country.
5. Import with the settings of `routing-engine/config.yml`, changed only in paths, port and the folder of web pages. All
   paths are relative, so the folder can be moved, and nothing in it tells where it was made.
6. Start the engine from the finished folder, make the check of 6.8, step 5, and work out the walks (6.3 and 6.7) for this package.
7. Stop it, remove logs, and compress.

**Only the region's streets.** The map of all Finland made the package ten times larger. Without the rest, addresses farther away are not
found, and there are no car trips or walks there. Trains to places farther away stay, as they come from the timetable.

**Starting it.** The start file runs the engine in its own window; closing the window stops everything. The browser is opened
once the engine answers. If the same package is already running, only the browser is opened. If something else
has the port, it says so and stops. It never picks another port: browsers keep profiles and homes by address, port
included, so they would seem to be lost. The engine answers on this computer only (`127.0.0.1`).

**On Linux.** MOTIS is one statically linked program, so the distribution does not matter. `start.sh` needs only Bash and
coreutils: without `xdg-open` it shows the address to open. File managers may run it without a terminal; it then opens one,
so that there is a window to close. If it finds none, it runs without a window. The log goes to `~/.cache/tampere-housing-map.log`. The archive is a
`.tar.xz`, which keeps the file executable and is much smaller than a `.tar.gz`.

**Version.** `version` in `package.json` is the only place where it is set. It is in the names of the archive and folder, in `README.txt` and in "About".
A package with only newer data gets a new patch version too, so that any two packages can be told apart.

**Newer data.** The package does not update itself. A new one replaces the folder; profiles and homes stay in the
browser, as the address is the same. The timetables end when Nysse's feed does.

### 6.10 Find places in one panel

Status: built 26 December 2026 (Phase 13).
A clickable mockup with made-up homes is in `docs/mockups/find-places.html`. Where the two differ, this text holds.

**Why.** The first panel was a form, a list of results and a page of details at once, in 360 px. With five homes,
the list of homes started below the middle of the window, and the details of one left two small
scrolling areas. The scoring stayed as it was (6.7); what changed is where things are, and how homes are edited.

**One panel, one view at a time.** "Find places" takes the place of the left panel, at the same spot and 360 px wide,
and "Map" brings the left panel back. Opening and closing hide and restore layers as now (6.7). There are three views, each
as high as it needs, up to the window:

| View | Opened by | Left by |
|---|---|---|
| Results | "Find places" | "Map" |
| Details of a home or area | A click on it in the list, table or map | "Results", or Esc |
| What matters | "Edit", or a click on the summary | "Done", or Esc |

Going back to the results keeps their tab, filters and scroll position, and puts the focus on the home or area that was open.
Esc first closes an open dialog or stops waiting for a click on the map.

**What shows in every view.** A routing engine that does not answer, with "Try again" (FR-9.12). Messages about homes, such as those of
the other kind of price (6.4), show in the results.

**No general menu.** Each control is where it is used:

| Control | Place |
|---|---|
| Choosing a profile, saving one as new, managing profiles | A dropdown beside the title of the results |
| Choosing a list of homes, adding one, managing lists | The top of the homes table; also above the homes in the results when there is more than one list |
| Pasting ads, importing CSV, adding by hand | "Add homes" above the homes; "Paste ads" and "Add a home" in the table |
| Exporting CSV | The bottom of the table |
| Reset to starting values | The end of "What matters" |
| Data sources | "About" in the left panel (6.6) |
| Language | The left panel, as now |

"Manage" opens a dialog to rename, delete, export and import, with the rules of 6.4.

**Results.**

1. A summary of what counts: each destination with its limit, for example "Work ≤ 45 min", then the other criteria by their short names, and "Edit".
   The sign ≤ is used only when places over the limit are left out; otherwise it is "Work ~ 45 min".
2. Two tabs, "My homes" with their number, and "Areas". It opens on the homes when there are any, else on the areas.
3. *My homes:* one row each, with rank, address, price, size, the time to the first destination, the rating, and the score with its colour.
   Remarks such as "not on the map" are in the row. "Filter" opens the filters of 6.4 and tells how many are in use. Above the list are "Add homes" and "Table".
4. *Areas:* the ten best postal areas, each by its best hexagon (FR-9.6). "Only in Tampere" is on at first, lasts for the visit, and
   limits this list only, not the map. A row has the time to the first destination, the price, marked when estimated, and the score.

An area is "steady" (6.7) when the same postal area is among the ten every time a weight is moved. This takes the place of the 1 km rule, with the
list limited to Tampere or not as it is shown.

**First use.** Without a destination, the best places are those with the nicest surroundings, however far away: with the starting values, first is
the centre of Valkeakoski. So while a profile has no destination, the results ask "Where do you go often?" in place of the list, with the search and the map below.
"Go on without one" shows the list at once, and the choice is kept with the profile. Homes that were saved earlier are listed below the question, never hidden by it.

**Setting a destination.** By address, or by a click on the map as now; both are always offered when both work. The search follows the rules
of 6.4: it asks only an engine of one's own, so without one there is only the click. It starts from the third letter, 0.3 s after the last key, cancels the
earlier request, and offers up to five places to choose from. Places near the centre of Tampere are preferred, those outside the study area left out,
and names that begin as typed come first (`src/routing/placeSearch.ts`). It never picks one by itself, unlike the search for homes, whose rules for an exact match stay.
The chosen name becomes the destination's name, which can be changed. After that "What matters" shows with the destination's card open, also when it
answered the first question.

**Details.**

- "Results", the position in the list ("3 of 12"), and buttons to the previous and next one, in the order of the list.
- Name, facts, score and rank. For a home, its rating and note; the note's field keeps what 6.4 says of it.
- "Why this score": the short name, bar and value of each criterion, drawn by the code of the hover card (6.7). What the card has no room for goes
  below the value: where an estimated price comes from, the name of the shop, the wait.
- Public transport is told as departure, arrival and minutes, "7:13–7:52, 39 min". The arrival is the set time less the wait, and the departure is
  the arrival less the travel time, so no request is needed. This replaces "39 min, then about 57 min wait", which was read as a mistake.
- "Route" unfolds the trips of 6.7. They are drawn on the map whether it is open or not.
- The rank's range, or whether the area is steady and what it depends on, with its explanation.
- For a home: "Edit", "Open the ad", "Move on the map" and "Remove".

A click on a hexagon opens its details also when it is not among the ten best; then there is no position, and no previous or next.

**What matters.** Three groups: "Where you go often", "Nearby" and "Home". One card for each criterion in use, with its name, its limit in a few words, and
the weight as a slider from 1 to 5 with its number, all on one line. Opening the name shows the rest, one card at a time:

| Group | In the opened card |
|---|---|
| Where you go often | Name, "Travel by", arrival time; for each way in use the two values and "Leave out"; for the car traffic and parking |
| Nearby | "Travel by"; the two values, in metres or minutes; for the car traffic and parking; "Leave out", and the notes on daycares and schools |
| Home | To buy or rent and the dwelling type; the two values, "Leave out", and estimates for the price; availability as a card of its own |

A destination that counts by several ways has a slider for each, in the opened card; its closed card shows them as text. The day of the timetable is one for all destinations, below them.
"Ideal" is called "Full points up to" and "Unacceptable" "No points from", since a place beyond the latter is not left out unless asked. For availability, where more is better, they are
"Full points from" and "No points up to". "Rule out" is called "Leave out places over 45 min".

A new destination starts with "Leave out" on. A destination with a limit that does nothing is hard to understand: a home 45 minutes away, at the limit, was ranked first.
Profiles saved earlier keep their switches, and other criteria start with it off, as now.

The map and scores follow each change, as now. The legend is on the map, at the lower right, so that it shows in every view.

**Editing homes in the table.** The table (`table.ts`) opens over the map, as now, and its cells are fields. There is no edit mode and nothing to save.
Two sets of columns keep it narrow; both begin with address, score and rating, and end with "Show" and "Remove":

| Set | Columns | Can be edited |
|---|---|---|
| Edit facts | Price, size, €/m², rooms, floor, built, free, note | All but €/m² |
| Compare distances | Rank and range, difference from the area's average, travel time from the chosen place, each criterion in use | None |

The other facts, sale or rent, layout, type and link, are edited in the details.

- **Saving.** A cell is saved when it is left or on Enter. An emptied cell clears the value, except the address.
- **Keys.** Tab goes right, Enter down, Shift with either the other way. Esc brings back what was in the cell; pressed again, it closes the table.
- **Order.** Editing never moves a row. Rows are sorted when the table opens, when a title is clicked and when filters change. The score and €/m² of the row
  change at once, and so do the map and the results.
- **Checks** are those of the form today (6.4). A value that makes no sense is marked and not saved, with the reason below the table; the last valid one stays in use.
- **Address.** One cell, "Street 5, District, Municipality". When the last part is no municipality of the study area, Tampere is added. A changed address is looked up as in 6.4,
  and the row tells while that goes on and when nothing is found. Correcting only the district does not move the home.
- **Adding.** "Add a home" adds an empty row at the end, with the kind of price that is scored. It is saved once it has an address. If it repeats a home on the list, it is not saved, and that home's row is pointed out.

**Editing in the details.** "Edit" turns the details into fields, with all facts of the home, saved and checked by the same code as the table. It is the way to edit on a phone. A note there
warns about pasting the ad again (6.4).

**Undo.** Removing a home, criterion or destination, editing a home, pasting or importing homes, and resetting can each be undone once: a message tells what was done, with "Undo". It stays
for at least 10 seconds, or in the table until the next change, and while it has the pointer or focus. Undoing brings back everything, ratings and notes included. There is no history of
earlier steps. Removing all homes, deleting a list or profile, and replacing notes from a file still ask first.

**Phones.** In windows narrower than 760 px, both the left panel and Find places become a sheet at the bottom. Find places has three heights, changed by dragging or tapping its handle: a strip, half the
window at first, and nearly all of it. The map moves so that what is selected is in the part that shows. Fields and buttons are at least 34 px high, and text in fields is 16 px, below which
phones zoom in. The table scrolls sideways with the address in place. The tool is still designed for a desktop screen (section 2).
The map's credits would cover most of what is left of it, so they fold after 5 seconds behind the usual "i" button. The summary is one line that scrolls sideways, and the table
leaves setting filters to the results.

**Accessibility.** Changing views moves the focus to the new view's title. Messages and undo are announced. Cells are named by column and home. Bars have their points as text. Colour is never the only sign: scores are written out, and places left out say so.

**Look.** As now: the browser's own buttons and fields, grey cards, underlined tabs and the colours of `src/style.css`. While Find places is open, the timetable's lines are drawn at three quarters of their opacity, and fainter while a trip is drawn (`setFaded`).

**Code.** `src/score/panel/` has a module for each view and one for the address search; `src/listings/panel.ts` gives the homes tab, and `table.ts` and `editor.ts` share `fields.ts`. `src/sheet.ts` has the heights on phones.
`src/undo.ts` keeps the last change, and `src/listings/revert.ts` takes one back without what has changed since. What is stored stays readable: homes, lists and criteria keep their form, and profiles get one new, optional entry, whether the first question was passed over. Exported files of either age can be imported.
Every text is in English and Finnish.

## 7. Processed data files

| File | Content |
|---|---|
| `manifest.json` | Datasets present, with their files, source, fetch time and attribution |
| `transit/lines.geojson` | One feature per line, direction and shape: `routeId`, `shortName`, `longName`, `mode`, `color` (the feed's own; the map colours by mode) |
| `transit/stops.geojson` | One point per stop: `stopId`, `code`, `name`, `zone`, `modes`, `lines` (`routeId` of every line that calls there on any day in the feed) |
| `transit/train-lines.geojson` | Tracks of the local trains, cut at the edge of the study area; same properties as `lines.geojson`, with one `routeId` per letter |
| `transit/stations.geojson` | Stations where those trains stop; same properties as `stops.geojson`, with `zone` null |
| `transit/timetables/<stopId>.json` | One file per stop and station with lines: the first date `from`, `patterns` of departures (`line`, `headsign`, `minutes` after midnight), and `days`, the pattern of each date. About 3,400 files, 9 MB; the largest 72 kB |
| `services/places.geojson` | One point per service: `id`, `type` (`grocery`, `daycare`, `school`, `college`, `health` or `pharmacy`), `name`, `address`, `url` and `grades` (each null when not known), `hasEveningCare` |
| `transit/walks.json` | Only with an engine of one's own, written by `npm run engine`: seconds on foot along streets, up to 20 minutes, from each place with a stop (`latitude,longitude`) to hexagons, as index in `cells` and seconds in turns. 3,487 places, 1.6 MB |
| `transit/meta.json` | `validFrom` and `validTo` (first and last date with departures), `feedTimestamp` |
| `prices/postal-areas.geojson` | Postal code polygons for the study area: `postalCode`, `name`, `municipality` |
| `prices/sale.json` | Price per m² and sale count by postal code, dwelling type and year. Suppressed prices are null, with the count kept when known |
| `prices/municipal-sale.json` | The same by municipality name, for flats and terraced houses, to estimate missing prices |
| `prices/rent.json` | Monthly rent per m² and number of tenancies by area, dwelling size and quarter, without subsidised rents: `current` for the three parts of Tampere, with `areaOf` listing their postal codes, and `archived` by postal code. Types in `src/prices/types.ts` |
| `sports/places.geojson` | One feature per sports facility, a point or the lines of a track: `id`, `type` (`beach`, `swimmingHall`, `winterSwimming`, `outdoorGym`, `jogging` or `skiing`), `name`, `address`, `url`, `lengthKm` and `litKm` (each null when not known), and `facilities`, those known to be there. 0.5 MB |
| `score/cells.json` | One entry per residential hexagon: H3 `cell`, `postalCode`, `residentialShare`, walking distances `greenM`, `forestM`, `lakeM` (null when none), and `services`: `metres` and `name` (or null) of the nearest `grocery`, `school`, `daycare`, `health`, `pharmacy` and each type of `sports/places.geojson`. 6.8 MB |
| `score/walks.json` | Only with an engine of one's own, written by `npm run engine`: walks along streets from the hexagons in `cells`. `metres` to each of `green`, `forest`, `lake` and the services, null where the estimate of `score/cells.json` stays; `services`, the nearest of each as index in `names`; `rides`, with `seconds` and the nearest (`names`, as index in `allNames`) by `bike` and `car`; and `madeFrom`, a checksum of the data used. 3.0 MB |
| `green/shares.json` | Green share by H3 cell, in whole per cent: 62,443 hexagons, 1.3 MB. Loaded when its layer is switched on |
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
| D11 | Weighted score with limits, not a ratio | Handles any number of criteria, no single extreme wins, and each place's points explain its rank (6.7) |
| D12 | Homes, green areas, forests and lakes for the score come from Corine 2024 | One source already in use covers them all for every municipality, with separate classes for each |
| D13 | Car times only from a self-hosted engine, set apart from public transport | A default limit of 128 places per request makes a whole region a bulk job on the hosted service; the rest of the app keeps working without the engine |
| D14 | Single trips only from an engine of one's own | Each place looked at is a request, and homes' positions stay on the computer; the hosted service allows 720 routing requests a day |
| D15 | Walks between stops and hexagons are worked out ahead, by the engine's own data script | They do not depend on time; asking for them with every departure took 6 to 15 s instead of 0.1 s |
| D16 | Texts in typed modules without a translation library; a change of language reloads the page | Two languages need no more, and nothing has to be drawn again piece by piece |
| D17 | MOTIS serves the packaged app, started by a batch file | One program for both, nothing to install, and no second language or runtime; Electron or a bundled Node.js would only add size |
| D18 | Find places in one panel with one view at a time, in place of a second panel with tabs (Phase 13) | Setting up, browsing and looking closely are done one after another; each gets the full height, and the map more room |
| D19 | Homes are edited in the table itself, saved cell by cell, with undo (Phase 13) | Correcting several homes should not take opening each; undo costs less than a question before every change |

## 9. Known limitations and risks

- **Without an engine of one's own, walking is approximated** by straight-line distance. Around Pyhäjärvi and
  Näsijärvi this can shade places that need a long walk around water. Lakes themselves are not
  shaded, but a far shore can be. Observed error: 5 minutes too fast for one last walk in Nokia (see the
  Phase 2 acceptance check in `PLAN.md`). Walks to green areas, lakes and shops in the score are then
  such estimates too.
- **Where one can enter a green area, forest or lake shore is not known.** Walks along streets lead to the easiest point
  of its edge to reach, which can be a private shore or a fence.
- **Walks of a hexagon are to its centre**, up to 200 m from a home in it.
- **Trains count as public transport.** Coverage includes VR trains, which Nysse's
  own journey planner may not offer. Only local trains (M and R) are drawn;
  long-distance trains also stop at Nokia, Tesoma, Lempäälä and Orivesi, and count in
  coverage without being shown.
- **Single-departure coverage is noisy.** The hour-long window of FR-3.8 evens it out, with an engine of one's own. The same goes for
  the arrival time of a destination in the area score, where it is evened out (6.7).
- **Timetable horizon.** Coverage is only available for dates inside the feed.
- **Hosted routing is a community service.** Its policy allows light,
  non-commercial use: at most 720 routing requests per 24 hours, and published
  open-source code for anything beyond light prototyping. It may change or become
  unavailable. See `DATA_SOURCES.md`.
- **The hosted timetable ends before Nysse's.** Dates after it can still be chosen and then
  show only walking, without an error (found 25 December 2026: nothing after mid-March, while
  Nysse's feed runs to 11 April). An engine of one's own covers the whole feed.
- **An engine of one's own can fall behind.** It keeps the timetables it imported, while the
  dates on offer follow the latest `npm run data`. `npm run engine` renews both (6.8), but has to be run by hand.
- **The package knows only the region's streets.** A workplace in Helsinki, for example, cannot be found by address (6.9).
- **The package grows old.** Its timetables, prices and streets are those of the day it was made (6.9).
- **The package is not signed.** Windows may warn of an unknown publisher at the first start.
- **MOTIS API stability.** The API has changed between versions; pin the version
  when self-hosting and keep all calls inside `MotisProvider`.
- **Rents are coarse.** Statistics Finland's current rent table has only three
  sub-areas for Tampere, and none for its neighbours. The postal-code rent table was
  archived with data to 2025Q4. Both are averages of running tenancies, which lag
  behind the asking rents of new ones.
- **Sale prices are annual and suppressed for small counts.** They cover old dwellings
  in housing companies only, not detached houses.
- **City green data ends at the Tampere border.**
- **The score finds areas, not homes.** Prices are the same across a postal area, so
  within one only travel times and distances tell hexagons apart. Prices per m² also
  say nothing of condition, age or housing company charges.
- **Prices are missing in many areas.** Of 133 postal areas, 38 (one-room flats) to
  58 (terraced houses) have a sale price from 2023 or later, and 16 (three-room flats)
  to 42 (one-room flats) an archived rent. The score estimates the rest (6.7), roughly
  where only the municipality's average is known.
- **Car times ignore congestion.** The allowance is the same everywhere, while real
  queues are not.
- **Distances are not access.** A nearby lake may have a private shore, and a straight
  line may cross water or a motorway.
- **Listing data has no open source.** Homes come from what the user copies, so they are only
  as fresh as the last paste. Homes no longer advertised stay until removed.

## 10. Open questions

1. Resolved: the repository is public under the MIT licence (decision D10).
2. Resolved: the region-wide green source is Corine Land Cover 2024 (decision D9).
3. Resolved: archived postal-code rents (to 2025Q4) are shown as a separate choice
   beside the current coarse rents, marked with their last quarter.
4. Resolved: local trains M and R are drawn, with their stations from Nokia to
   Toijala, from the Digitraffic rail feed (decided 25 Dec 2026).
5. Resolved: the user's own routing engine finds the addresses of homes (6.4).
6. Phase 7: are the starting values and weights in 6.7 right for the user?
7. Phase 7: which shops matter besides grocery shops, if any?
8. Phase 13: should new destinations leave out places over their limit from the start (6.10)? Designed so, and to be judged in use.
