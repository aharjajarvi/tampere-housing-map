/** MOTIS, in the version that `routing-engine/compose.yaml` runs in Docker. */
export const motisVersion = '2.11.4';
const release = `https://github.com/motis-project/motis/releases/download/v${motisVersion}`;

/** What differs between the packages. Each is made on the system it is for (spec section 6.9). */
export interface Target {
  /** Of the package, and of the folder with its own templates. */
  name: 'windows' | 'linux';
  engineUrl: string;
  /** Published with the release. What does not match is never run. */
  engineSha256: string;
  program: string;
  archiveType: 'zip' | 'tar.gz';
  lineEnd: '\r\n' | '\n';
  /** Added to what the licences say of the engine. */
  engineNote: string;
}

/** By `process.platform`. Both are for 64-bit Intel and AMD processors. */
export const targets: Readonly<Partial<Record<NodeJS.Platform, Target>>> = {
  win32: {
    name: 'windows',
    engineUrl: `${release}/motis-windows.zip`,
    engineSha256: '5617760d47c1828f11a45bc9d034d719dd1dded1e1ac694fd14a3cf757450ad0',
    program: 'motis.exe',
    archiveType: 'zip',
    // Batch files can fail without it.
    lineEnd: '\r\n',
    engineNote: ' The Microsoft Visual C++ runtime comes with it.',
  },
  linux: {
    name: 'linux',
    engineUrl: `${release}/motis-linux-amd64.tar.bz2`,
    engineSha256: 'b521bb29c961a3b994ff4dac663778ba64fee7b4cfaf3f2b20ff1d5e1d15e0dc',
    program: 'motis',
    // Keeps the start file executable, as a zip might not.
    archiveType: 'tar.gz',
    lineEnd: '\n',
    engineNote: '',
  },
};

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

/** Fills in `{{name}}`, and ends every line in the same way. */
export function fillTemplate(
  text: string,
  values: Readonly<Record<string, string>>,
  lineEnd: Target['lineEnd'],
): string {
  return text
    .replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
      const value = values[name];
      if (value === undefined) throw new Error(`Nothing to put in place of {{${name}}}`);
      return value;
    })
    .replace(/\r?\n/g, lineEnd);
}
