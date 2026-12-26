import { readFile } from 'node:fs/promises';
import { unzipSync } from 'fflate';
import { attributions, services } from '../../src/config';
import type { Dataset } from '../dataset';
import { downloadIfChanged, readDownloadMeta } from '../download';
import { writeProcessed } from '../output';
import { buildLines, buildMeta, buildStops } from './convert';
import { inspectFeed } from './inspect';
import { buildTimetables, clearTimetables, writeTimetables } from './timetables';

const feedFile = 'data/raw/gtfs_tampere.zip';

export const transit: Dataset = {
  id: 'transit',
  async fetch() {
    const result = await downloadIfChanged(services.nysseGtfsUrl, feedFile);
    console.log(`  ${feedFile}: ${result}`);
  },
  async build() {
    const files = unzipSync(await readFile(feedFile));
    for (const { name, rows, columns } of inspectFeed(files)) {
      console.log(`  ${name}: ${rows} rows (${columns.join(', ')})`);
    }
    const read = (name: string): string => {
      const bytes = files[name];
      if (!bytes) throw new Error(`The feed has no ${name}`);
      return new TextDecoder().decode(bytes);
    };
    const download = await readDownloadMeta(feedFile);
    const published = download.lastModified && new Date(download.lastModified).toISOString();

    const lines = buildLines(read);
    const stops = buildStops(read);
    const meta = buildMeta(read, published);
    await writeProcessed('transit/lines.geojson', lines);
    await writeProcessed('transit/stops.geojson', stops);
    await writeProcessed('transit/meta.json', meta);
    const timetables = buildTimetables(read, { line: (id) => id, stop: (id) => id });
    // The rail dataset adds its stations to the same directory afterwards.
    await clearTimetables();
    await writeTimetables(timetables);

    const lineCount = new Set(lines.features.map((line) => line.properties.routeId)).size;
    console.log(`  built ${lineCount} lines in ${lines.features.length} patterns`);
    console.log(`  built ${stops.features.length} stops`);
    console.log(`  built timetables of ${timetables.size} stops`);
    console.log(`  valid ${meta.validFrom} to ${meta.validTo}`);
    return {
      files: [
        'transit/lines.geojson',
        'transit/stops.geojson',
        'transit/meta.json',
        'transit/timetables/',
      ],
      sourceUrl: download.url,
      fetchedAt: download.fetchedAt,
      attribution: attributions.nysse,
    };
  },
};
