# Data sources

Every external endpoint the project uses or has evaluated. "Verified" means the
endpoint was called on that date and returned what is described. Re-verify and
update the date when you touch a source.

## Licences and terms of use

Read on 2026-12-25 (plan item P0-6). Check again before publishing anything.

| Source | Licence or terms | Attribution and conditions | Where stated |
|---|---|---|---|
| Nysse GTFS | CC BY 4.0 | Credit Tampere public transport (Nysse) and link the licence. The ITS Factory wiki names the older "Tampere City Open Data License" instead; the city's portal is taken as authoritative. | [data.tampere.fi](https://data.tampere.fi/data/en_GB/dataset/tampereen-joukkoliikenteen-aikataulut-ja-reitit-gtfs) |
| Nysse Journeys API | CC BY 4.0 | As above. | [data.tampere.fi](https://data.tampere.fi/data/en_GB/dataset/journeys-api) |
| Tampere parks and green areas (`locus:Asemakaavoitettu_vihera_...`) | CC BY 4.0 | Credit the City of Tampere. | [data.tampere.fi](https://data.tampere.fi/data/en_GB/dataset/tampereen-asemakaavoitettujen-puistojen-ja-suojaviheralueiden-osat) |
| Tampere schools and daycares (`KOULUT_GSVIEW`, `PAIVAKODIT_GSVIEW`) | CC BY 4.0 | Credit the City of Tampere. | [Schools](https://data.tampere.fi/data/en_GB/dataset/tampereen-koulut), [daycares](https://data.tampere.fi/data/en_GB/dataset/tampereen-paivakodit) |
| Tampere land cover (`maanpeite:...`) | **Not confirmed** | No entry found in the city's open data catalogue. The layer carries the keyword "julkinen" (public), and the service declares fees and access constraints "NONE", which is not a licence. Fine to display locally; do not publish derivatives before asking the city (avoindata@tampere.fi). | GeoServer capabilities |
| Other Tampere GeoServer layers | Per dataset | Look each one up in the catalogue before use. | [data.tampere.fi](https://data.tampere.fi/) |
| Lipas | CC BY 4.0, by the project's own README; not confirmed on lipas.fi | "Sports facilities: Lipas.fi, University of Jyväskylä, [sampling date]". The date is in "About". | [README](https://github.com/lipas-liikuntapaikat/lipas) |
| Statistics Finland tables (13mu, 13mx, 15fa, 13eb) | CC BY 4.0 | "Source: Statistics Finland", preferably with table and date. | [Terms of use](https://stat.fi/en/about-us/get-to-know-statistics-finland/legislation/terms-of-use) |
| Statistics Finland Paavo and postal areas | CC BY 4.0 | For example "Postal code area boundaries, Statistics Finland", with download date and licence. | Same page |
| OpenFreeMap | Free, no key, no request limit; no warranty. No automated collection of tiles beyond its offline-download limits. | OpenMapTiles and OpenStreetMap credits are required; MapLibre adds them automatically. | [Terms](https://openfreemap.org/tos/), [FAQ](https://openfreemap.org/) |
| Transitous | Non-commercial, light use, best effort. Source code must be published under an open-source licence; "light prototype testing before that is fine". Contact them first above 720 `/plan`, `/one-to-many` or `/one-to-all` requests per 24 h. | Visible link to https://transitous.org/sources/ plus OpenStreetMap credit. Browser apps are identified by `Referer` and should show contact information on the page. | [API usage policy](https://transitous.org/api/) |
| Digitraffic rail GTFS | CC BY 4.0 | "Source: Fintraffic / digitraffic.fi, license CC 4.0 BY". | [Terms](https://www.digitraffic.fi/en/terms-of-service/) |

Consequence for Phase 2: the hosted Transitous service suits prototyping, but
regular use needs either a published open-source repository or the self-hosted
engine from Phase 5. The repository is published for this reason.

## Transit

| Source | Endpoint | Key | Verified | Result |
|---|---|---|---|---|
| Nysse GTFS timetable feed | `https://data.itsfactory.fi/journeys/files/gtfs/latest/gtfs_tampere.zip` | No | 2026-12-25 | 200, 17.3 MB zip, last modified 2026-12-17. Sends `ETag` and `Last-Modified`, and answers 304 to a conditional request. Contents: see below. |
| Nysse Journeys API | `https://data.itsfactory.fi/journeys/api/1/` | No | 2026-12-25 | `lines`: 102 lines. `stop-points`: 3,435 stops with name, code, location, fare zone, municipality. `routes?lineId=3`: 8 routes with encoded geometry. `municipalities`: 11. |
| Nysse GTFS-RT vehicle positions | `https://data.itsfactory.fi/journeys/api/1/gtfs-rt/vehicle-positions/pb` | No | 2026-12-25 | 404. Not needed; correct URL unknown. |
| Digitraffic rail GTFS | `https://rata.digitraffic.fi/api/v1/trains/gtfs-passenger.zip` | No | 2026-12-25 | 200, 5.0 MB zip, but 406 without `Accept-Encoding: gzip`. No `ETag` or `Last-Modified`; republished daily. Contents: see below. Also for self-hosted routing. |
| Digitransit Waltti routing (GraphQL) | `https://api.digitransit.fi/routing/v2/waltti/gtfs/v1` | Yes, header `digitransit-subscription-key` | 2026-12-25 | 401 without key, as documented. Not used: no isochrone support found in its docs. |

### Contents of the Nysse GTFS feed

Inspected 2026-12-25, feed published 2026-12-17. `npm run data` prints the file
list again for the current feed.

| File | Rows | Notes |
|---|---|---|
| `agency.txt` | 1 | Nysse |
| `routes.txt` | 102 | 2 trams (`route_type` 0: lines 1 and 3) and 100 buses (type 3). **No trains.** Trams are all `da2128`, buses all `1a4a8f`. |
| `trips.txt` | 67,749 | Every trip has a `shape_id` and `direction_id` |
| `shapes.txt` | 97,181 | 346 shapes, so the Journeys API geometry is not needed. 346 distinct line, direction and shape combinations; 200 line and direction pairs |
| `stops.txt` | 3,435 | All have a code, zone (A, B or C) and `municipality_id`. 3,429 are used by some trip |
| `stop_times.txt` | 2,178,056 | 152 MB unpacked. Hours run up to 28, meaning past midnight |
| `calendar.txt` | 163 | Services start 2026-12-13 at the earliest and end 2027-04-11 at the latest |
| `calendar_dates.txt` | 122 | Exceptions from 2026-12-24 to 2027-04-02 |
| `transfers.txt` | 2,659 | |
| `fare_attributes.txt`, `fare_rules.txt` | 3, 7 | |
| `municipalities.txt` | 11 | Not a standard GTFS file; same codes as `src/config.ts` |

- There is no `feed_info.txt`, so the validity period has to come from
  `calendar.txt` and `calendar_dates.txt`.
- Data values are quoted, header names are not.
- Every date from 2026-12-13 to 2027-04-11 has departures, at normal volume apart
  from the holidays.
- Tram line 1 also has trips that start in Hervanta, so it is drawn there too.
- Cross-check on 2026-12-25: the lines built for eight stops were compared with
  `journeys?stopPointId=` in the Journeys API. Five match. Stops 5299, 5351 and
  7016 have extra lines (39, 91, 92 and 93) that run on school days only; the API
  returned just the holiday timetable then in force.
- The folder also holds `extended_gtfs_tampere.zip` of about the same size; not
  inspected.

## Routing and reachability

| Source | Endpoint | Key | Verified | Result |
|---|---|---|---|---|
| Transitous (hosted MOTIS) | `https://api.transitous.org/api/v6/one-to-all` | No | 2026-12-25 | 200 with `Access-Control-Allow-Origin: *`; server reports MOTIS v2.11.4. Usage policy: see above. Details below. |
| MOTIS (self-hosted) | `https://github.com/motis-project/motis` | n/a | 2026-12-25 | Image `ghcr.io/motis-project/motis:2.11.4` runs in Docker with the settings in `routing-engine/`. Import 24 s, 0.9 GB on disk, 0.5 GB of memory. Used for car times and, when set in `.env.local`, public transport. Twenty simultaneous `one-to-all` requests took 0.2 s. With `geocoding: true` the import takes about a minute, and `/api/v1/geocode?type=ADDRESS&text=…` finds OpenStreetMap addresses in 10–80 ms, similar names included. Without `type` it also finds stops and other places by the start of a name, in 6–40 ms (tried 2026-12-26 with 8 words such as "Hatanpään valt" and "nokia aren"). `place=lat,lon&placeBias=5` puts those near Tampere first; without it about half were elsewhere in Finland. The same address can come up several times. |
| MOTIS for Windows | `https://github.com/motis-project/motis/releases/download/v2.11.4/motis-windows.zip` | No | 2026-12-26 | 49 MB, matches the SHA-256 GitHub lists (`5617760d…450ad0`). MIT. Has the Visual C++ runtime with it. Imports in about a minute, serves files from `web_folder`, and answered 12 queries as the engine in Docker did. Cannot read data imported on Linux ("invalid static version"). Used by `npm run package`. |
| MOTIS for Linux (x86-64) | `https://github.com/motis-project/motis/releases/download/v2.11.4/motis-linux-amd64.tar.bz2` | No | 2026-12-26 | 53 MB, matches the SHA-256 GitHub lists (`b521bb29…5e0dc`). MIT. One statically linked program. Answered 12 queries as the engine in Docker did. Used by `npm run package` on Linux. |
| Geofabrik, OpenStreetMap extract of Finland | `https://download.geofabrik.de/europe/finland-latest.osm.pbf` | No | 2026-12-25 | 782 MB, matches the published `.md5`. © OpenStreetMap contributors, ODbL. Downloaded by hand. |
| OpenTripPlanner Travel Time API | `/otp/traveltime/isochrone` | n/a | Not run | Documented as an unsupported sandbox feature; the docs page under `/en/latest/` returned 404 on 2026-12-25. Rejected. |

### MOTIS `one-to-all`

Read on 2026-12-25 from the project's
[openapi.yaml](https://github.com/motis-project/motis/blob/master/openapi.yaml)
(API version v6) and tried against Transitous. `/api/v1/one-to-all` still answers
and gave the same durations; v6 needs MOTIS 2.9 or newer.

| Parameter | Meaning | Default |
|---|---|---|
| `one` | `latitude,longitude`, or a stop id | required |
| `time` | Departure, or arrival with `arriveBy=true`; ISO 8601 | now |
| `maxTravelTime` | Minutes | 90 |
| `arriveBy` | `true` gives the places from which `one` can be reached. **Works** (3,483 stops) | `false` |
| `maxPreTransitTime` | Longest walk from `one`, in seconds. For `arriveBy=true` it is `maxPostTransitTime` | 900 |
| `pedestrianSpeed` | Metres per second | not stated |
| `pedestrianProfile` | `FOOT` or wheelchair | `FOOT` |
| `useRoutedTransfers` | Walk transfers along streets | `false` |
| `transitModes` | For example `RAIL` or `TRAM`; empty means walking only | all |
| `maxTransfers`, `minTransferTime`, `additionalTransferTime`, `transferTimeFactor` | Transfer limits | 14, 0, 0, 1 |
| `realtimeMode` | `OFF` uses the timetable only | `REALTIME` |

Response: `{ one, all: [{ place, duration, k }] }`.

- `duration` is in whole minutes. The documentation does not state the unit.
- `k` is the number of connections: 0 is walking only, 1 is a direct trip.
- Only stops are returned, not arbitrary places. The walk at `one` follows
  streets. The walk after the last stop is not included, so the app adds it.
- **No travel-time limit on the hosted server.** The documentation mentions a
  server-side maximum, but `maxTravelTime=1000` was accepted and returned 102 MB.
  Never send large values.
- **Several requests at once are partly refused**, without CORS headers, so a browser
  sees only a network error (five at once, 2026-12-25). One after another they all worked.
- **The hosted timetable for Nysse ended between 1 and 15 March 2027** when tried on
  2026-12-25; the feed itself runs to 11 April.
- **Dates outside the timetable are not an error.** A 2028 date returned 200 with
  only the 165 stops within walking distance. A place with no stops nearby gives an
  empty list.
- 60 minutes from Keskustori on a weekday at 08:00 returns about 3,500 stops,
  1 MB, in 0.7 s.
- The same stop can appear more than once, because Nysse stops also come from the
  national Fintraffic feed, and stations are listed next to their platforms.
- Local trains are included. With `transitModes=RAIL`, Nokia is 28 minutes from
  Keskustori, Tesoma 21, Lempäälä 48, Viiala 55 and Toijala 60 (Monday
  2026-12-28 at 08:00).

### Local engine compared with Transitous (public transport)

Tried on 2026-12-25 for departures from Keskustori and arrivals in Hervanta on a
Monday at 08:00, over the residential hexagons. With default options the local engine
is slower for about a fifth of them, by up to 28 minutes, because it misses walks
between nearby stops when changing. With `useRoutedTransfers=true` sent to both, 95 %
differ by about a minute or less, at most 3.5. The app turns it on for a local engine (P5-2). What
remains: the hosted service also has long-distance coaches from the national feed, and it
missed some changes on foot that Nysse's planner and the local engine find.

### MOTIS `plan` (single trips)

Used by `MotisTripProvider`, on an engine of one's own only. Tried on 2026-12-26 on the local engine (2.11.4) at `/api/v6/plan`, for four
trips to Keskustori arriving by 08:00 on 12 January 2027, with `fromPlace` and `toPlace` as
`latitude,longitude`, `time`, `arriveBy=true`, `useRoutedTransfers=true` and `realtimeMode=OFF`.

- 200 with `Access-Control-Allow-Origin: *`, in 45 to 77 ms.
- `numItineraries=1` alone still returned 2 to 5 trips (47 to 113 kB). With `searchWindow=0` too,
  the one trip tried came back alone, 23 kB.
- Each itinerary has `startTime`, `endTime`, `duration` in seconds, `transfers` and `legs`. A leg has
  `mode`, `routeShortName`, `from`, `to`, its times, and `legGeometry`, an encoded polyline with
  6 decimals.
- Walks follow streets. Rides follow streets and tracks since the import has `with_shapes: true`
  (2026-12-26; both feeds have `shapes.txt`). Before, they had one point per stop.
- Trips on foot only come under `direct`, not `itineraries`.
- Walks to the first stop are at most 15 minutes unless `maxPreTransitTime` (seconds) says more.
  When no trip suits, one from much earlier can come back, even from the day before.
- The hosted service counts `plan` towards its 720 requests a day. It was not tried.
- Used by `MotisStreetProvider` too, for one route by car or bike: `directModes=CAR` or `BIKE`, an empty `transitModes`, `maxDirectTime`
  in seconds and `maxMatchingDistance=250`. The route is under `direct`, about 80 kB, in 20 ms. Tried on
  2026-12-26 from 200 hexagons to Keskustori: durations equal those of `one-to-many` without `arriveBy`, and
  differ by up to 90 s with it.

### MOTIS `one-to-many` (car and bike times)

`https://api.transitous.org/api/v1/one-to-many`, read from the same documentation on
2026-12-25 and tried with one request. Street routing between one place and many, with
`mode` `WALK`, `BIKE` or `CAR`. Required: `one`, `many`, `mode`, `max` (seconds),
`maxMatchingDistance` (metres), `arriveBy` (`true` is many to one). Coordinates are
`latitude;longitude`. `POST` takes the same as JSON, and is what the app uses.

- Result: 200 with `Access-Control-Allow-Origin: *`. By car to Keskustori: 13 minutes
  from Hervanta, 17 from Nokia, 21 from Lempäälä. Durations are in seconds, and there
  is no time of day, so no traffic. Not compared with another route planner.
- The number of places is limited by the server setting `onetomany_max_many`, 128 by
  default ([setup.md](https://github.com/motis-project/motis/blob/master/docs/setup.md)).
  The hosted server's own value was not tested. Do not use it for whole-region grids.
  `routing-engine/config.yml` sets 20,000 for the local one.
- Local engine: 8,582 hexagons to one place in about 0.4 s. An empty object can mean over
  the limit, no road nearby, or a road cut off from the rest; they look the same.

- `max` is compared with a cost, not with the duration: with 5,400 a drive of 553 s was found, with 1,800 it was not. Of 90,611 drives
  within 20 minutes, 409 were missing with 3,000 and 90 with 4,000; of 11,194 rides, 1 and none (tried 2026-12-27).
- Bike (`mode=BIKE`): 4.2 m/s, the same both ways, so hills do not count. About 0.1 s to look 90 minutes around, by car 0.4 s, however few
  the places. Five pairs gave the same time as `plan` with `directModes=BIKE` (tried 2026-12-27).

Walks (`mode=WALK`), tried on the local engine on 2026-12-26, and used by `MotisWalkProvider`:

- About 1.2 m/s. `pedestrianSpeed` is not a parameter of this request, and changes nothing when sent.
- 2,791 hexagons around Keskustori, up to 90 minutes: 0.4 s. From 2,527 stops to the hexagons around each: 12 s.
- `withDistance: true` adds metres along the streets. They leave out the way between a place and the nearest street,
  which `duration` includes, so the app uses `duration` (tried 2026-12-27).
- `max` above `street_routing_max_direct_seconds` is refused with an error.

### MOTIS `one-to-many-intermodal` (not used)

`/api/experimental/one-to-many-intermodal`, tried on the local engine on 2026-12-26 with `POST`. Public
transport with walks along streets at both ends, from one place straight to many. Coordinates are
`latitude,longitude`; with `;` it answers 404 "unknown feed id". From Keskustori to 4,044 hexagons
within 60 minutes it took 6 s, and 15 s with walks of up to 30 minutes, for one departure. Too slow for sliders,
windows of departures and the area score, so walks are stored instead (spec 6.3).

### Nysse journey planner (for checking by hand)

`https://reittiopas.tampere.fi/reitti/NAME::LAT,LON/NAME::LAT,LON?time=UNIX_SECONDS`
opens a search between two positions (encode `::` and `,`). Used in a browser on
2026-12-25 for the Phase 2 acceptance check; the app does not call it.

## Base map

| Source | Endpoint | Key | Verified | Result |
|---|---|---|---|---|
| OpenFreeMap | `https://tiles.openfreemap.org/styles/positron` | No | 2026-12-25 | 200, style JSON, `Access-Control-Allow-Origin: *`. Renders in the app; MapLibre logs three harmless filter warnings about road shields. |

## Green space

| Source | Endpoint | Key | Verified | Result |
|---|---|---|---|---|
| Tampere GeoServer capabilities | `https://geodata.tampere.fi/geoserver/ows?service=WFS&version=2.0.0&request=GetCapabilities` | No | 2026-12-25 | 200, 202 feature types. |
| Tampere land cover, green surface 2025 | Layer `maanpeite:maanpeite_2025_viherpinta` (WFS and WMS under `/geoserver/maanpeite/`) | No | 2026-12-25 | WFS: 3,686,966 polygons with `maanpeiteluokka_selite` (for example "Puusto yli 20m") and `maanpeiteluokka_koodi`. WMS GetMap in EPSG:3857 returns PNG with `Access-Control-Allow-Origin: *`. Use WMS; too large for vector loading. Time per 256-pixel tile: 0.4 s at tile zoom 15, 1 to 5 s at 13, 33 s at 11; a 512-pixel tile at 10 took 45 s. No cached tile service offers it, and responses carry no cache headers. Six classes: low vegetation, and trees by height (2–4, 4–10, 10–15, 15–20, over 20 m). |
| Tampere parks and green areas | Layer `locus:Asemakaavoitettu_vihera_RpaParkPart_Polygon_gsview` (WFS under `/geoserver/locus/`) | No | 2026-12-25 | 14,545 polygons with park name, type, use class, maintenance class, area. `srsName=EPSG:4326` works. Whole layer as GeoJSON: 20 MB in 3 s, without `ETag` or `Last-Modified`. Parts belong to 1,640 parks, identified by `viheralueen_nimi_ja_tunnus` (municipality code 837, name in capitals, plan code in varying styles). Footpaths are left out of the polygons. Covers zoned areas only, 28 km² in all. |
| Other Tampere layers seen | `maankaytto:PIRVIR_ALUE` (regional recreation areas), `locus:locus_t_RpaVegetation_gsview` (street and park trees), `metsavaratieto:metsikko_ja_puustotiedot` (forest stands), `julkinen:kkp_hakemusrajaus_20250324` (national urban park) | No | 2026-12-25 (listed only) | Present in capabilities; not sampled. |
| OpenStreetMap extract for Finland (Geofabrik) | `https://download.geofabrik.de/europe/finland/finland-latest.osm.pbf` | No | 2026-12-25 (headers only) | 200 after a redirect to a dated file; 782 MB, updated daily, with `ETag`. No smaller regional extract is listed. Proposed for Phases 5 and 7; not downloaded. |
| OpenStreetMap via Overpass | `https://overpass-api.de/api/interpreter` | No | 2026-12-25 | 200 when the request names its client in `User-Agent`; without one, 406. The pipeline sends one query for `shop=supermarket` and `convenience` in the study area and keeps the answer for 30 days: 240 shops, 146 kB, with `center` for buildings. Six have no name; duty-free shops and a kiosk are tagged as convenience shops and are left out. © OpenStreetMap contributors, ODbL. |
| OpenStreetMap services via Overpass | As above | No | 2026-12-26 | A second query, for `amenity` = `kindergarten`, `school`, `clinic`, `doctors`, `hospital` and `pharmacy`, also kept for 30 days. 226 schools, 140 daycares, 57 pharmacies, 17 hospitals and 80 clinics in the whole rectangle. Many of the clinics are departments of a hospital. Levels of schools are rarely tagged: `isced:level` on five, `grades` on 34. |
| Lipas, sports facilities | `https://api.lipas.fi/v2/sports-sites` with `type-codes`, `city-codes` (without zeros in front), `page` and `page-size` (at most 100; 500 gives 400) | No | 2026-12-27 | 200, JSON with `pagination` and `items`: `status`, `type`, `name`, `www`, address, `properties` and GeoJSON geometries with heights. 3,300 in the study area's municipalities, 2,799 of them `active`. Used: types 3220 and 3230 (126 active beaches and swimming places), 3110 (10 swimming halls), 3240 (24), 1130 (149 outdoor gyms), 4401 (75 jogging tracks) and 4402 (130 ski tracks); 12 pages with the municipalities around, kept for 30 days. Types are described at `/sports-site-categories`. Five of the 39 most used links were dead. |
| Tampere schools and daycares | Layers `KOULUT_GSVIEW` and `PAIVAKODIT_GSVIEW`, WFS under `/geoserver/yleishyodylliset_ja_muut_julkiset_palvelut/` | No | 2026-12-26 | 63 schools for comprehensive education (one without a position) and 127 daycares, private ones included, with name, address, link as HTML, grades, and evening or shift care. Names tell of temporary premises. `srsName=EPSG:4326` works. |
| Syke Corine Land Cover 2024, 20 m raster | WMS `https://paikkatiedot.ymparisto.fi/geoserver/inspire_lc/wms`, layer `LC.LandCoverRaster.2024`; WCS under `/inspire_lc/wcs`, coverage `inspire_lc__LC.LandCoverRaster.2024` | No | 2026-12-25 | WMS: EPSG:3857 PNG with `Access-Control-Allow-Origin: *`, 0.1 to 0.3 s per tile at zoom 9 to 14. Pixels hold four-digit class codes, each class drawn in a fixed colour; a custom style (`sld_body`) was ignored, so the app recolours the tiles itself. The legend (`GetLegendGraphic` as JSON) lists the codes: 1111 blocks of flats, 1121 small houses, 1411 parks, 3111 to 3133 forest, 5111 rivers, 5121 lakes. For the area score, the pipeline fetches the WCS coverage once, already in WGS84 (`subsettingCrs` and `outputCrs` set to EPSG:4326, `subset=Long(...)` and `Lat(...)`): the whole study area is an uncompressed 16-bit GeoTIFF, 5,672 × 4,743 pixels, 60 MB, in 10 s. Sports areas, golf courses and holiday homes share one colour. WCS: `GetCoverage` with `subset=E(...)` and `subset=N(...)` in EPSG:3067 metres returned a 10 × 10 km GeoTIFF of class codes (16-bit, 2 MB) in 0.3 s. |
| Copernicus Urban Atlas 2018 | `https://copernicus.discomap.eea.europa.eu/arcgis/rest/services/UrbanAtlas/UA_UrbanAtlas_2018/MapServer` | No | 2026-12-25 | 403, both from a script and from a browser. Not usable. |
| MML topographic database and maps | `https://avoin-paikkatieto.maanmittauslaitos.fi/maastotiedot/features/v1/collections`, `https://avoin-karttakuva.maanmittauslaitos.fi/avoin/wmts/1.0.0/WMTSCapabilities.xml` | Yes | 2026-12-25 | 401 without a key. Not compared. |
| OpenStreetMap land cover in the OpenFreeMap tiles | Layers `landcover`, `landuse` and `park` of the base map's own vector source | No | 2026-12-25 | Already loaded with the base map; needs no further requests. |

### Daycares and schools: comparison (plan item P11-1)

Compared on 2026-12-26, inside Tampere. A place counts as missing when the other source has none of its type within 150 m.

| | City of Tampere | OpenStreetMap | Of the city's, missing in OpenStreetMap |
|---|---|---|---|
| Daycares | 127 | 72 | 58 |
| Comprehensive schools | 62 | 73 schools of all levels | 14 |

So the city's data is used for both inside Tampere. The city's layer has no upper secondary schools. Elsewhere only OpenStreetMap
was looked at, and it is thin for daycares: 2 in Valkeakoski, and none in Orivesi, Hämeenkyrö and Kuhmoinen. The app says so.

### Region-wide green: comparison (plan item P3-3)

Compared on 2026-12-25 for Pirkkala, Nokia and Kangasala, with both sources drawn
in the same four categories: [images/green-comparison.jpg](images/green-comparison.jpg).
"Green" here is forest, parks and sports areas, open nature and farmland.

| Area (about 7 × 7 km, land only) | Green: Corine | Green: OSM | Corine forest also in OSM | OSM wood also in Corine |
|---|---|---|---|---|
| Pirkkala | 55 % | 51 % | 87 % | 88 % |
| Nokia | 59 % | 59 % | 91 % | 87 % |
| Kangasala | 72 % | 65 % | 84 % | 92 % |

Neither shows gardens and street trees.

| | Corine 2024 | OpenStreetMap |
|---|---|---|
| Consistency | One method and year everywhere | Depends on local mappers; some woods missing, for example south of Nokia centre |
| Small woods among houses | Many shown | Few shown |
| Edges | 20 m squares, visible when zoomed in | Sharp, with paths |
| Work needed | Recolour or filter classes, in the browser or the pipeline | Style layers only |
| Requests | A second map server | None |
| Green share per cell (FR-4.4) | Simple to compute from the raster | Needs polygon processing |
| Licence | CC BY 4.0 ([avoindata.fi](https://www.avoindata.fi/data/en/dataset/syke-maanpeite-wms)) | ODbL, credited already |

Chosen on 2026-12-25: Corine, for its even coverage across municipalities, which is what
comparing places to live needs, and because it makes FR-4.4 easy. The difference is
small, so OpenStreetMap remains a sound fallback.

### Contents of the Digitraffic rail feed

Inspected 2026-12-25; service dates to 2027-12-31. The whole of Finland, 625 routes.

- `route_type` 109 is local trains, whose short name is the line letter; 102 is
  long-distance trains, with a route for every train number.
- Local trains in the study area are M (Toijala–Tampere–Nokia) and R
  (Helsinki–Tampere, some to Nokia). There is one route per pair of end stations.
- `stop_times.txt` also lists stations passed without stopping, marked with
  `pickup_type` and `drop_off_type` both 1. Sääksjärvi is one of them.
- Stops are platforms with a `parent_station`; the station is the point to show.

## Prices and areas

| Source | Endpoint | Key | Verified | Result |
|---|---|---|---|---|
| Statistics Finland, sale prices by postal code | `https://pxdata.stat.fi/PxWeb/api/v1/en/StatFin/ashi/13mu.px` | No | 2026-12-25 | Annual 2009 to 2025, 1,724 postal areas, 4 dwelling types, price per m² and sale count. GET returns the variables, POST the data (`json-stat2`). Variable codes: `timeperiod_y`, `postinumeroalue_4_20220101`, `talotyyppi_6_20131021`, `contentscode`. Example: 33100, one-room flats, 2025: 4,256 €/m², 97 sales. Has 92 of the 133 areas in use. |
| Statistics Finland, sale prices by municipality | `https://pxdata.stat.fi/PxWeb/api/v1/en/StatFin/ashi/13mx.px` | No | 2026-12-25 | Annual 2006 to 2025, 301 municipalities, flats (3), terraced houses (1) and both (0). Variable codes: `timeperiod_y`, `kunta_1_20150101` (three-digit codes), `talotyyppi_5_20111209`, `contentscode`. Without a building type in the request it returns both together. Has all 11 of the study area, but no flats for Vesilahti. Example: Tampere, flats, 2025: 3,062 €/m², 3,402 sales. |
| Statistics Finland, rents (current) | `https://pxdata.stat.fi/PxWeb/api/v1/en/StatFin/asvu/15fa.px` | No | 2026-12-25 | Quarterly, 2025Q1 to 2026Q3. 85 areas; for the study area only Tampere, its three parts, and Pirkanmaa. Rent per m² by financing type (non-subsidised, government-subsidised, total) and room count, for running tenancies and for new ones. The app uses running tenancies without subsidy. |
| Statistics Finland, definition of the rent areas | `https://api.stat.fi/classificationservice/open/api/classifications/v2/classifications/alue_44_20260101/classificationItems?content=data&meta=max&lang=fi&format=json` | No | 2026-12-25 | The `includes` note of 837_1, 837_2 and 837_3 lists their postal codes: 11, 11 and 14, together all 36 of Tampere. Differs from the older lists on stat.fi (2015, 2018). |
| Statistics Finland, rents by postal code (archived) | `https://pxdata.stat.fi/PxWeb/api/v1/en/StatFin_Passiivi/asvu/statfinpas_asvu_pxt_13eb_2025q4.px` | No | 2026-12-25 | Rents without subsidy per m² and number of tenancies, 2015Q1 to 2025Q4, 3 room counts. No longer updated. Has 45 of the 133 areas; 40 have a value for 2025Q4. Suppressed under 20 observations. |
| Statistics Finland postal areas | `https://geo.stat.fi/geoserver/postialue/wfs`, layer `postialue:pno_2026` | No | 2026-12-25 | 133 areas for the study area, chosen with `cql_filter=kunta IN (...)`; 250 kB in EPSG:4326. Codes in `posti_alue`. `pno_tilasto_2026` has the same areas with Paavo statistics, and calls the code `postinumeroalue`. |

Missing values are null in `json-stat2`; `status` says why. `"..."` means withheld as
confidential, and in table 13mu the number of sales is then still given. `"."` means
there is nothing to report. Only the classification service sends `Last-Modified`, and
none sends `ETag`, so the pipeline keeps its copies for seven days. A request that names a
postal code missing from the table was not tried; the pipeline asks only for codes the
table lists.

## Listings

| Source | Status |
|---|---|
| Etuovi, Vuokraovi | No public API found. `robots.txt` on both blocks a list of named AI crawlers. Alma Media's [marketplace terms](https://www.almamedia.fi/markkinapaikkaehdot/) (read 2026-12-25) allow personal, non-commercial use, but forbid collecting parts of the service into a collection of one's own, and using manual or automated software to retrieve or copy content without written consent. A plain text link to an ad is allowed. Do not fetch automatically. Alma sells Etuovi listing data to companies through Alma Insights; no Vuokraovi product is listed and no price is given. |
| Oikotie Asunnot | Has an [API](https://docs.asunnot.oikotie.fi/), but only for a company's own ads, by contract; keys are "not available for private users" (read 2026-12-25). `robots.txt` blocks named AI crawlers. Terms of use not read. Do not fetch automatically. |
| Lumo (landlord) | Not used. 2026-12-25: `sitemap-apartments.xml` lists 108 flats in Tampere. In 5 sampled ads, schema.org data in the page gave rent and availability, and coordinates; the one read in full also had address, area and rooms. `robots.txt` has no restrictions. [Terms](https://lumo.fi/kayttoehdot) (12.3.2026) allow copies for personal, non-commercial use and forbid loading the site; a clause against combining the material with other material may or may not be limited to commercial use. Ask before fetching. |
| SATO (landlord) | Not used. 2026-12-25: `fi-apartment-sitemap.xml` lists 126 flats in Tampere, some already taken (3 of 6 sampled were `OutOfStock`). The page's schema.org data has address, rent, area and rooms, but only the district's coordinates. `robots.txt` allows it. No terms of use found. Ask before fetching. |
| asuntojen.hintatiedot.fi (realised sale prices) | 2026-12-25: `/haku/` redirects to `/haku/vuokratiedot`. Yle has reported the sale price data was removed. Treat as unavailable until checked by hand. |
| Maanmittauslaitos property transactions | Requires an agreement; not open. Covers real estate, not housing-company flats. |

## Reference pages

- Digitransit APIs: https://digitransit.fi/en/developers/apis/1-routing-api/
- Tampere open data portal: https://data.tampere.fi/
- Transitous documentation: https://transitous.org/doc/
- Statistics Finland table 13mu: https://pxdata.stat.fi/PxWeb/pxweb/fi/StatFin/StatFin__ashi/statfin_ashi_pxt_13mu.px
