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
residential areas by travel time to your own destinations and by price, weighted as you choose. See the [plan](docs/PLAN.md) for
what comes next.

## Getting started

```
npm install
npm run data
npm run dev
```

Then open http://localhost:5173. Other commands are listed in
[AGENTS.md](AGENTS.md).

## Documentation

| Document | Purpose |
|---|---|
| [INDEX.md](INDEX.md) | Map of the repository |
| [docs/SPEC.md](docs/SPEC.md) | Requirements and architecture |
| [docs/PLAN.md](docs/PLAN.md) | Phased work plan |
| [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md) | External data sources and their verified status |
| [AGENTS.md](AGENTS.md) | Rules for AI coding agents and contributors |

## Requirements

Node.js 22.12 or newer and git. Docker is needed only from Phase 5 (self-hosted
routing).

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
