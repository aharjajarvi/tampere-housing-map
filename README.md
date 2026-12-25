# Tampere housing map

A personal tool for finding housing in the Tampere region. It puts the things
that matter for choosing where to live on one interactive map:

- every Nysse bus and tram line and the local trains, with stops
- travel-time coverage from any spot by public transport and walking, for a
  chosen travel time and departure time (including night schedules)
- green space
- area-level housing prices

Housing ads from listing sites are planned as a later extension.

## Status

The map shows every Nysse line and stop and the local trains M and R, with filters, and the area reachable from
a chosen spot within a chosen time and departure, Tampere's green cover and
parks, forests and farmland across the region, and sale prices and rents by area. "Find places" scores
residential areas by travel time to your own destinations, by public transport or car, walking distance to nature, lakes and grocery shops, and price, weighted as you choose. See the [plan](docs/PLAN.md) for
what comes next.

## Getting started

```
npm install
npm run data
npm run dev
```

Then open http://localhost:5173. Other commands are listed in
[AGENTS.md](AGENTS.md).

## Comparing homes

Open "Find places", then Homes and "Add homes from copied ads". Select and copy everything on a
page of rental ads on Vuokraovi or Oikotie, paste it and press "Add homes"; repeat for more pages. The homes are ranked by your own
criteria and shown as numbered markers, and can be compared in a sortable table. They are saved only in your browser. The app fetches
no ads itself; check that the site's terms allow what you do with them.

## Your own routing engine

Car times in "Find places" need this, and so does finding the addresses of imported homes. Public transport can use it too: it is faster, does
not load the community service, and covers the whole timetable, which the hosted service
did not (checked 25 December 2026: nothing after mid-March). The engine is [MOTIS](https://github.com/motis-project/motis), run in Docker from
`routing-engine/`. It needs the timetables from `npm run data`, about 2 GB of disk
and, when running, about 0.5 GB of memory.

1. Download the street map of Finland (about 780 MB) from
   https://download.geofabrik.de/europe/finland-latest.osm.pbf and save it as
   `motis-data/input/finland.osm.pbf`.
2. Import the street map and timetables (about a minute):

   ```
   docker compose -f routing-engine/compose.yaml run --rm import
   ```

3. Start the engine. It answers on this computer only, at http://localhost:8080:

   ```
   docker compose -f routing-engine/compose.yaml up -d
   ```

4. Add these to `.env.local`, and restart `npm run dev`. Leave the first one out to keep
   public transport on the hosted service:

   ```
   VITE_ROUTING_BASE_URL=http://localhost:8080
   VITE_CAR_ROUTING_BASE_URL=http://localhost:8080
   ```

It starts again with Docker, until you stop it with
`docker compose -f routing-engine/compose.yaml stop`. The engine keeps the timetables it
imported: when `npm run data` has downloaded newer ones, repeat steps 2 and 3, with
`up -d --force-recreate` in the last one. For newer roads, also repeat step 1.

After updating the project, repeat steps 2 and 3 as well if `routing-engine/config.yml`
changed; otherwise car times or the address search can fail.

Long-distance coaches are not in these timetables, so places by a main road can look
farther than on the hosted service.

## Documentation

| Document | Purpose |
|---|---|
| [INDEX.md](INDEX.md) | Map of the repository |
| [docs/SPEC.md](docs/SPEC.md) | Requirements and architecture |
| [docs/PLAN.md](docs/PLAN.md) | Phased work plan |
| [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md) | External data sources and their verified status |
| [AGENTS.md](AGENTS.md) | Rules for AI coding agents and contributors |

## Requirements

Node.js 22.12 or newer and git. Docker is needed only for the routing engine
of your own.

## Licence

The code and documentation are under the [MIT licence](LICENSE). Third-party data
is not: it keeps its own licence, listed in [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md).
Two files in this repository contain such data:

| File | Source and licence |
|---|---|
| `src/routing/fixtures/keskustori-2027-01-12T0600Z.json` | Response recorded from [Transitous](https://transitous.org/sources/). Timetables and stops: Nysse, and Fintraffic / digitraffic.fi, both [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Street data: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, ODbL |
| `docs/images/green-comparison.jpg` | Map: © [OpenMapTiles](https://openmaptiles.org/), © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, ODbL. Land cover: Corine 2024, [Syke](https://www.avoindata.fi/data/en/dataset/syke-maanpeite-wms), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), recoloured |

The app calls the community-run Transitous service by default, which allows only
light, non-commercial use. If you run your own copy, read its
[usage policy](https://transitous.org/api/) first. The licence of Tampere's green
cover layer is unconfirmed; the app only displays it from the city's server.
