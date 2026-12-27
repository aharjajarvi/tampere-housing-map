# Tampere housing map

A personal tool for finding housing in the Tampere region. It puts the things
that matter for choosing where to live on one interactive map, and ranks areas and
single homes by what matters to you. It runs on your own computer, with open data.

![Residential areas around Tampere coloured by score, with a card listing one area's travel times, walks and price](docs/images/find-places.jpg)

## Getting started

Download the package for your computer from the [latest release](https://github.com/aharjajarvi/tampere-housing-map/releases/latest).
It has everything, and nothing is installed.

**Windows** 10 (version 1803) or newer, 64-bit:

1. Download the file ending in `-windows.zip`. Right-click it and choose "Extract All".
2. In the extracted folder, double-click `Start.cmd`. Windows may warn of an unknown publisher, as the program is not signed;
   to go on, choose "More info" and "Run anyway".

**Linux**, 64-bit Intel or AMD:

1. Download the file ending in `-linux.tar.xz` and extract it.
2. Run `start.sh` in the extracted folder, from the file manager or a terminal.

The map opens in your browser. Keep the window that opened with it: closing it stops the map. To remove
the program, delete the folder.

The package needs about 0.4 GB of space, and the internet for the background and nature maps. Its streets and addresses cover the Tampere
region only. It does not update itself, and its timetables end in time ("About" at the bottom of the menu tells
the version). With a newer release, delete the old folder; your profiles and homes stay in your browser.

To change the code or use newer data, see [For developers](#for-developers).

## What it does

### Find the best places to live

"Find places" gives every residential area a score from 0 to 100. Tell where you go
often, by address or on the map, and choose how much each thing counts and which places to leave out:

- travel time to each destination, by public transport, bike, car or several of them
- how close it is, on foot, by bike or by car, to a green area, a forest, a lake and a grocery shop, and if you like to a school, a daycare, a
  health centre, a pharmacy, a beach, a swimming hall, an outdoor gym, or a jogging or ski track
- price or rent, estimated where none is published
- availability: how many homes are sold or rented in the area

"Edit" above the results opens what matters, where criteria can be added and removed. Many daycares outside Tampere are missing
from the data, so that criterion works best inside it.

Point at an area to see its strengths and weaknesses at a glance. Save different sets of
destinations and criteria as named profiles, and switch between them.

### Compare homes

Copy a page of ads, for rent or for sale, and paste it in. The homes are ranked by the same criteria, each
with its own price or rent, and shown as numbered markers.

![Twelve homes ranked in a list and as numbered markers on the map](docs/images/homes.jpg)

Correct prices, notes and other facts directly in the table, and the scores follow. "Compare distances" shows the
difference from the average price of the area, and every criterion. Click a title to sort, and "Undo" takes back the last change.

![The same homes in a table with fields for editing](docs/images/homes-table.jpg)

The homes in these pictures are made up.

### See how far you get

The area within reach of any spot by public transport and walking, for a chosen date, time
and longest trip, leaving or arriving. Add a second place, such as another workplace, to see what is within
reach of both. You can also see the typical time over an hour of departures. Night schedules work too. Lines and labels show where another
transfer is needed.

![Area within 45 minutes of the centre of Tampere, coloured by travel time, with outlines by number of transfers](docs/images/travel-time.jpg)

### Explore the map

Sale prices and rents by postal code, dwelling type and year, with the price history of an
area and a total for the size you want:

![Sale prices of one-room flats by postal code](docs/images/prices.jpg)

Every Nysse bus and tram line, the local trains M and R, and their stops, with filters, along
with parks, forests and farmland across the region, and how green each part of it is:

![Tram, bus and train lines on top of parks](docs/images/transit.jpg)

The "Services" layer has grocery shops, daycares, schools, health centres, hospitals and pharmacies, each with an icon of its
own. Click one for its address and web page, or to measure travel times from it. Outside Tampere some are missing,
daycares above all. "Sports and swimming" has public beaches, swimming halls, winter swimming places, outdoor gyms, and
jogging and ski tracks.

Click a stop to open its timetable for any date: every departure of the day, how often each line
runs, and a warning on days with an unusual number of departures.

![Timetable of a stop in the centre: intervals by line, and departures by hour](docs/images/timetable.jpg)

## Adding homes from ads

Open "Find places", then "My homes" and "Add homes". Select and copy everything on
a page of ads on Vuokraovi, Etuovi or Oikotie, for rent or for sale, paste it and press "Add
homes"; repeat for more pages. A home that is on two sites is added once. Homes can be kept in several named lists.

"Add a home" in the table adds one by hand, and any fact can be changed there or with "Edit" in a home's details. Homes can be
filtered by your rating, price, size, and whether they are within the travel time chosen for the map.

The app fetches no ads itself; check that the site's terms allow what you do with them.

Select a home to rate it yes, maybe or no and to write a note. The score stays as it is, but
homes rated "no" are not ranked. A range after a rank, such as "2 (1–4)", tells how it changes when
one weight is moved a step.

### In a spreadsheet

"Export CSV" in the table saves the homes of the list, with your ratings and notes, for Excel or another spreadsheet.
Edit them there, save as CSV and bring the changes back with "Add homes" and "Import CSV"; keep the `id` column, by which homes
are recognised. A list of your own can be imported too: it needs a column named `address`, for example
"Hämeenkatu 10, Tampere", and can have any of the others an exported file shows.

## Language

The app speaks Finnish and English. It follows the language of your browser, with English for all others;
"Language" at the bottom of the menu changes it. Names of columns in CSV files are the same in both.

## Moving to another browser

Profiles and lists of homes live in one browser. "Manage" at the end of either's dropdown has "Export", which
saves them to a file, and "Import", which adds them in another browser. It is also a way to
keep a backup.

## Privacy

Your destinations, criteria and homes are saved only in your browser, and in the files you
export, which hold your notes on homes too. The packages work out routes and look up addresses on your own computer.
If you run from source without [an engine of your own](#your-own-routing-engine), the places you measure travel times from or to are sent to
Transitous, but addresses are never sent anywhere. The background map is loaded from
OpenFreeMap, and the nature and green cover layers from Syke and the City of Tampere.

## For developers

### Run from source

You need Node.js 22.12 or newer and git.

```
git clone https://github.com/aharjajarvi/tampere-housing-map.git
cd tampere-housing-map
npm install
npm run data
npm run dev
```

Then open http://localhost:5173. `npm run data` downloads the timetables, prices and nature
data; run it again now and then to update them. Other commands are listed in
[AGENTS.md](AGENTS.md).

From source, some things need [a routing engine of your own](#your-own-routing-engine), run in Docker:

| | Without your own engine | With it, or in a package |
|---|---|---|
| Public transport times | From the hosted Transitous service | Yes, faster and for the whole timetable |
| Times by car and bike, to destinations and to what is nearby | No | Yes |
| Routes of trips in "Find places", by public transport, bike and car | No | Yes |
| Homes from ads | Set each on the map by hand | Addresses are found for you |
| Destinations | Click them on the map | Also by searching for an address or place |
| Walks to and from stops, and to shops, services and nature | Estimated from straight lines | Along streets |
| Typical travel time over an hour | No | Yes |
| Everything else | Yes | Yes |

### Your own routing engine

The packages have this built in. When you run from source, times by car and bike in "Find places" need it, and so does finding addresses. Public transport can use it too: it is faster, does
not load the community service, and covers the whole timetable, which the hosted service
did not (checked 25 December 2026: nothing after mid-March). The engine is [MOTIS](https://github.com/motis-project/motis), run in Docker from
`routing-engine/`. It needs about 2 GB of disk, and about 0.5 GB of memory when running, but up to 3 GB
while importing.

1. Download the street map of Finland (about 780 MB) from
   https://download.geofabrik.de/europe/finland-latest.osm.pbf and save it as
   `motis-data/input/finland.osm.pbf`.
2. With Docker running, download the timetables, import everything, start the engine and work out walks from
   every stop, and ways on foot, by bike and by car from every home (about 35 minutes). Run `npm run data` first, as ways to shops, services and nature need it:

   ```
   npm run engine
   ```

   The engine answers on this computer only, at http://localhost:8080.

3. Add these to `.env.local`, and restart `npm run dev`. Leave the first one out to keep
   public transport on the hosted service:

   ```
   VITE_ROUTING_BASE_URL=http://localhost:8080
   VITE_CAR_ROUTING_BASE_URL=http://localhost:8080
   ```

It starts again with Docker, until you stop it with
`docker compose -f routing-engine/compose.yaml stop`.

Run `npm run engine` again now and then: Nysse publishes new timetables from time to time. It imports only when
something is new, and the engine is away for a minute or so meanwhile. `npm run data` tells when the engine has
fallen behind. Also run it after updating the project, and after repeating step 1 for newer roads.

Long-distance coaches are not in these timetables, so places by a main road can look
farther than on the hosted service.

### Make a package

```
npm run data
npm run package
```

This makes the package for the system it runs on, 64-bit Windows or Linux (x86-64). It needs the street map of
[step 1 above](#your-own-routing-engine) but not Docker, and takes a few minutes. The result is
`release/tampere-housing-map-<version>-windows.zip` (75 MB) or `release/tampere-housing-map-<version>-linux.tar.xz` (50 MB),
about 0.3 GB extracted. Only the Tampere region is cut out of the street map. Make a new one when Nysse publishes new timetables.

Before sharing a new package, raise the version, also when only the data is newer: `npm version patch --no-git-tag-version`.
The app shows it under "About".

### Documentation

| Document | Purpose |
|---|---|
| [INDEX.md](INDEX.md) | Map of the repository |
| [docs/SPEC.md](docs/SPEC.md) | Requirements and architecture |
| [docs/PLAN.md](docs/PLAN.md) | Phased work plan, and what comes next |
| [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md) | External data sources and their verified status |
| [AGENTS.md](AGENTS.md) | Rules for AI coding agents and contributors |

## Licence

The code and documentation are under the [MIT licence](LICENSE). Third-party data
is not: it keeps its own licence, listed in [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md).
These files in the repository contain such data:

| File | Source and licence |
|---|---|
| `src/routing/fixtures/plan-bus.json`, `plan-walk.json` | Trips from a local MOTIS engine. Timetables: Nysse, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Street data: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, ODbL |
| `src/routing/fixtures/keskustori-2027-01-12T0600Z.json` | Response recorded from [Transitous](https://transitous.org/sources/). Timetables and stops: Nysse, and Fintraffic / digitraffic.fi, both [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Street data: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, ODbL |
| `docs/images/green-comparison.jpg` | Map: © [OpenMapTiles](https://openmaptiles.org/), © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, ODbL. Land cover: Corine 2024, [Syke](https://www.avoindata.fi/data/en/dataset/syke-maanpeite-wms), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), recoloured |
| `docs/images/find-places.jpg`, `homes.jpg`, `homes-table.jpg` | Map: © [OpenMapTiles](https://openmaptiles.org/), © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, ODbL. Shops and roads: © OpenStreetMap contributors, ODbL. Homes and nature: Corine 2024, [Syke](https://www.avoindata.fi/data/en/dataset/syke-maanpeite-wms). Prices and postal areas: [Statistics Finland](https://stat.fi/en/statistics/ashi). Timetables: [Nysse](https://data.tampere.fi/data/en_GB/dataset/tampereen-joukkoliikenteen-aikataulut-ja-reitit-gtfs) and [Fintraffic / digitraffic.fi](https://www.digitraffic.fi/en/railway-traffic/). All three [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), converted |
| `docs/images/travel-time.jpg` | Map: © [OpenMapTiles](https://openmaptiles.org/), © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, ODbL. Timetables: [Nysse](https://data.tampere.fi/data/en_GB/dataset/tampereen-joukkoliikenteen-aikataulut-ja-reitit-gtfs) and [Fintraffic / digitraffic.fi](https://www.digitraffic.fi/en/railway-traffic/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), converted |
| `docs/images/timetable.jpg` | Map: © [OpenMapTiles](https://openmaptiles.org/), © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, ODbL. Timetables: [Nysse](https://data.tampere.fi/data/en_GB/dataset/tampereen-joukkoliikenteen-aikataulut-ja-reitit-gtfs) and [Fintraffic / digitraffic.fi](https://www.digitraffic.fi/en/railway-traffic/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), converted |
| `docs/images/prices.jpg` | Map: © [OpenMapTiles](https://openmaptiles.org/), © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, ODbL. Prices and postal areas: [Statistics Finland](https://stat.fi/en/statistics/ashi), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), converted |
| `docs/images/transit.jpg` | Map: © [OpenMapTiles](https://openmaptiles.org/), © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, ODbL. Lines: [Nysse](https://data.tampere.fi/data/en_GB/dataset/tampereen-joukkoliikenteen-aikataulut-ja-reitit-gtfs) and [Fintraffic / digitraffic.fi](https://www.digitraffic.fi/en/railway-traffic/). Parks: [City of Tampere](https://data.tampere.fi/data/en_GB/dataset/tampereen-asemakaavoitettujen-puistojen-ja-suojaviheralueiden-osat). Both [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), converted |

Run from source, the app calls the community-run Transitous service by default, which allows only
light, non-commercial use. If you run your own copy, read its
[usage policy](https://transitous.org/api/) first. The licence of Tampere's green
cover layer is unconfirmed; the app only displays it from the city's server.
