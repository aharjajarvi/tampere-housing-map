/** MOTIS for Windows, in the version that `routing-engine/compose.yaml` runs in Docker. */
export const motis = {
  version: '2.11.4',
  url: 'https://github.com/motis-project/motis/releases/download/v2.11.4/motis-windows.zip',
  /** Published with the release. What does not match is never run. */
  sha256: '5617760d47c1828f11a45bc9d034d719dd1dded1e1ac694fd14a3cf757450ad0',
} as const;

/**
 * The package's own port. Never change it: browsers keep profiles and homes by address, port
 * included, so everyone would lose sight of theirs.
 */
export const port = 8471;

/**
 * The engine's settings in Docker, turned into those of the package. All paths are relative:
 * the timetables and streets to this project, where the import runs, and the web pages to the
 * package, where the engine runs.
 */
export function toPackageSettings(dockerSettings: string): string {
  const changes = [
    ['  port: 8080\n', `  host: 127.0.0.1\n  port: ${port}\n  web_folder: app\n`],
    ['/input/osm/', 'motis-data/input/'],
    ['/input/gtfs/gtfs_tampere.zip', 'data/raw/gtfs_tampere.zip'],
    ['/input/gtfs/gtfs_rail.zip', 'data/raw/gtfs_rail.zip'],
  ] as const;
  let settings = dockerSettings;
  for (const [from, to] of changes) {
    if (!settings.includes(from)) throw new Error(`The engine's settings have no "${from.trim()}"`);
    settings = settings.replace(from, to);
  }
  if (settings.includes(' /input/')) throw new Error('The engine has settings unknown here');
  return settings;
}

/** Fills in `{{name}}`, and ends lines as Windows expects: batch files can fail without it. */
export function fillTemplate(text: string, values: Readonly<Record<string, string>>): string {
  return text
    .replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
      const value = values[name];
      if (value === undefined) throw new Error(`Nothing to put in place of {{${name}}}`);
      return value;
    })
    .replace(/\r?\n/g, '\r\n');
}
