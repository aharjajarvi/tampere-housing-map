import { readFile } from 'node:fs/promises';
import { unzipSync } from 'fflate';
import { attributions, services, studyArea } from '../../src/config';
import type { Dataset } from '../dataset';
import { downloadIfChanged, readDownloadMeta } from '../download';
import { writeProcessed } from '../output';
import { writeTimetables } from '../transit/timetables';
import { buildRail, buildRailTimetables } from './convert';

const feedFile = 'data/raw/gtfs_rail.zip';

export const rail: Dataset = {
  id: 'rail',
  async fetch() {
    // The server cannot say whether the feed changed. It is republished daily.
    const result = await downloadIfChanged(services.railGtfsUrl, feedFile, { keepForDays: 7 });
    console.log(`  ${feedFile}: ${result}`);
  },
  async build() {
    const files = unzipSync(await readFile(feedFile));
    const read = (name: string): string => {
      const bytes = files[name];
      if (!bytes) throw new Error(`The feed has no ${name}`);
      return new TextDecoder().decode(bytes);
    };
    const { lines, stations } = buildRail(read, studyArea.bounds);
    await writeProcessed('transit/train-lines.geojson', lines);
    await writeProcessed('transit/stations.geojson', stations);
    await writeTimetables(buildRailTimetables(read, stations));

    for (const name of new Set(
      lines.features.map(({ properties }) => `${properties.shortName} (${properties.longName})`),
    )) {
      console.log(`  built line ${name}`);
    }
    console.log(`  stations: ${stations.features.map((s) => s.properties.name).join(', ')}`);
    const { fetchedAt } = await readDownloadMeta(feedFile);
    return {
      files: ['transit/train-lines.geojson', 'transit/stations.geojson', 'transit/timetables/'],
      sourceUrl: services.railGtfsUrl,
      fetchedAt,
      attribution: attributions.rail,
    };
  },
};
