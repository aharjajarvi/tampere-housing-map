/**
 * Makes the package for Windows (`npm run package`): the built app, the routing engine and its
 * data in one folder that needs no installation, and a zip of it. See spec section 6.9.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { unzipSync } from 'fflate';
import { build } from 'vite';
import { finnishDate } from '../../src/time';
import type { TransitMeta } from '../../src/transit/types';
import { checkTimetable, findWalks, waitForEngine, walksFile } from '../engine/ready';
import { inputs, streetMap } from '../engine/state';
import { fillTemplate, motis, port, toPackageSettings } from './settings';

const name = 'tampere-housing-map-windows';
const folder = `release/${name}`;
const zip = `${folder}.zip`;
const engineFolder = `${folder}/engine`;
const templates = 'pipeline/package/windows';
const motisZip = `motis-data/download/motis-windows-${motis.version}.zip`;
const address = `http://127.0.0.1:${port}`;

async function main(): Promise<void> {
  if (process.platform !== 'win32')
    throw new Error('The package for Windows can only be made on Windows.');
  if (!existsSync(streetMap))
    throw new Error(`${streetMap} is missing. README.md tells where to download it.`);
  for (const file of [inputs.nysse, inputs.rail, 'data/processed/score/cells.json'])
    if (!existsSync(file)) throw new Error(`${file} is missing. Run "npm run data" first.`);
  // Otherwise the checks below would ask that one.
  if (await isAnswering()) throw new Error(`Close what is running at ${address} first.`);

  await rm(folder, { recursive: true, force: true });
  await rm(zip, { force: true });

  console.log(`MOTIS ${motis.version}`);
  await extractEngine(await downloadEngine());
  console.log('App');
  await buildApp();
  console.log('Import: takes a minute or two');
  await importData();
  const id = new Date().toISOString();
  await writeTexts(id);

  const engine = startEngine();
  try {
    await Promise.race([waitForEngine(address), failure(engine)]);
    await checkTimetable(address);
    await writeFile(join(folder, 'app', walksFile), JSON.stringify(await findWalks(address)));
    const served = await (await fetch(`${address}/build.txt`)).text();
    if (served.trim() !== id) throw new Error('The engine does not serve the app.');
  } finally {
    await stop(engine);
  }
  // Written by the import and by the run above; of no use to others.
  await rm(`${engineFolder}/data/logs`, { recursive: true, force: true });
  await rm(`${engineFolder}/data/timing.txt`, { force: true });

  console.log('Compressing: takes a minute');
  // Comes with Windows. Not found by name alone: Git has another "tar", which makes no zips.
  const tar = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe');
  await run(tar, ['-a', '-c', '-f', `${name}.zip`, name], 'release');
  const { size } = await stat(zip);
  console.log(`Made ${zip}, ${Math.round(size / 1e6)} MB`);
}

async function isAnswering(): Promise<boolean> {
  try {
    await fetch(address);
    return true;
  } catch {
    return false;
  }
}

async function downloadEngine(): Promise<Uint8Array> {
  if (existsSync(motisZip)) {
    const saved = new Uint8Array(await readFile(motisZip));
    if (isGenuine(saved)) return saved;
  }
  const response = await fetch(motis.url);
  if (!response.ok) throw new Error(`${motis.url} returned ${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (!isGenuine(bytes)) throw new Error('MOTIS is not the expected file. It was not used.');
  await mkdir(dirname(motisZip), { recursive: true });
  await writeFile(`${motisZip}.part`, bytes);
  await rename(`${motisZip}.part`, motisZip);
  return bytes;
}

function isGenuine(bytes: Uint8Array): boolean {
  return createHash('sha256').update(bytes).digest('hex') === motis.sha256;
}

/** Only the program and its libraries, not MOTIS's own web pages and map styles. */
async function extractEngine(bytes: Uint8Array): Promise<void> {
  const files = unzipSync(bytes, { filter: (file) => /^[\w-]+\.(exe|dll)$/.test(file.name) });
  if (!files['motis.exe']) throw new Error('motis.exe is not where it was in the archive');
  await mkdir(engineFolder, { recursive: true });
  for (const [file, content] of Object.entries(files))
    await writeFile(join(engineFolder, file), content);
}

async function buildApp(): Promise<void> {
  // These go before what `.env.local` says.
  process.env.VITE_ROUTING_BASE_URL = '/';
  process.env.VITE_CAR_ROUTING_BASE_URL = '/';
  await build({
    logLevel: 'warn',
    build: {
      outDir: `${folder}/app`,
      license: { fileName: 'licences.md' },
      chunkSizeWarningLimit: 2000,
    },
  });
}

async function importData(): Promise<void> {
  const settings = `${folder}/import.yml`;
  const text = (await readFile(inputs.config, 'utf8')).replace(/\r\n/g, '\n');
  await writeFile(settings, toPackageSettings(text));
  await run(`${engineFolder}/motis.exe`, ['import', '-c', settings, '-d', `${engineFolder}/data`]);
  await rm(settings);
}

async function writeTexts(id: string): Promise<void> {
  const { validTo } = JSON.parse(
    await readFile('data/processed/transit/meta.json', 'utf8'),
  ) as TransitMeta;
  const values = {
    id,
    port: String(port),
    made: finnishDay(finnishDate()),
    validTo: finnishDay(validTo),
    motisVersion: motis.version,
    licence: await readFile('LICENSE', 'utf8'),
  };
  for (const file of await readdir(templates)) {
    const text = fillTemplate(await readFile(join(templates, file), 'utf8'), values);
    // The part that `Start.cmd` runs stays out of sight.
    await writeFile(join(file.startsWith('open-') ? engineFolder : folder, file), text);
  }
  await writeFile(`${folder}/app/build.txt`, `${id}\n`);
  console.log(`Timetables until ${validTo}`);
}

/** "2027-04-11" as "11.4.2027". */
function finnishDay(date: string): string {
  return date.split('-').map(Number).reverse().join('.');
}

/** As `Start.cmd` does. */
function startEngine(): ChildProcess {
  return spawn(resolve(engineFolder, 'motis.exe'), ['server', '-d', 'engine/data'], {
    cwd: folder,
    stdio: 'ignore',
  });
}

function failure(child: ChildProcess): Promise<never> {
  return new Promise((_, reject) => {
    child.on('error', reject);
    child.on('exit', (code) => reject(new Error(`The engine stopped (${code})`)));
  });
}

async function stop(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.pid === undefined) return;
  const ended = new Promise((done) => child.once('exit', done));
  child.kill();
  await ended;
}

function run(program: string, parameters: readonly string[], cwd?: string): Promise<void> {
  return new Promise((done, reject) => {
    let output = '';
    const child = spawn(program, parameters, { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
    // Shown only when it fails: the import redraws its progress bars all the time.
    for (const stream of [child.stdout, child.stderr])
      stream.on('data', (data) => (output = (output + String(data)).slice(-4000)));
    child.on('error', reject);
    child.on('close', (code) =>
      code === 0 ? done() : reject(new Error(`${output}\n${program} failed (${code})`)),
    );
  });
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  console.error('The package was not finished.');
  process.exitCode = 1;
}
