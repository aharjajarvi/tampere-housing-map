/**
 * Makes the package for the system it runs on, Windows or Linux (`npm run package`): the built
 * app, the routing engine and its data in one folder that needs no installation, and an archive
 * of it. See spec section 6.9.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { unzipSync } from 'fflate';
import { build } from 'vite';
import { version } from '../../package.json';
import { finnishDate } from '../../src/time';
import type { TransitMeta } from '../../src/transit/types';
import {
  checkTimetable,
  findNearbyWalks,
  findWalks,
  hasNearbySources,
  nearbyWalksFile,
  waitForEngine,
  walksFile,
} from '../engine/ready';
import { inputs, streetMap } from '../engine/state';
import { clipMap } from './clip';
import {
  fillTemplate,
  mapBounds,
  motisVersion,
  port,
  regionMap,
  targets,
  toPackageSettings,
  type Target,
} from './settings';

const target = findTarget();
const name = `tampere-housing-map-${version}-${target.name}`;
const folder = `release/${name}`;
const archive = `${folder}.${target.archiveType}`;
const engineFolder = `${folder}/engine`;
const program = `${engineFolder}/${target.program}`;
const templates = ['pipeline/package/common', `pipeline/package/${target.name}`];
const engineArchive = `motis-data/download/${motisVersion}-${basename(target.engineUrl)}`;
const address = `http://127.0.0.1:${port}`;

function findTarget(): Target {
  const found = targets[process.platform];
  // MOTIS reads only data imported on the same system, and the import is run here.
  if (!found || (found.name === 'linux' && process.arch !== 'x64')) {
    console.error('Packages can be made on Windows and on 64-bit Linux (x86-64) only.');
    process.exit(1);
  }
  return found;
}

async function main(): Promise<void> {
  if (!existsSync(streetMap))
    throw new Error(`${streetMap} is missing. README.md tells where to download it.`);
  for (const file of [inputs.nysse, inputs.rail, 'data/processed/score/cells.json'])
    if (!existsSync(file)) throw new Error(`${file} is missing. Run "npm run data" first.`);
  if (!hasNearbySources()) throw new Error('Downloads are missing. Run "npm run data" first.');
  // Otherwise the checks below would ask that one.
  if (await isAnswering()) throw new Error(`Close what is running at ${address} first.`);

  await rm(folder, { recursive: true, force: true });
  await rm(archive, { force: true });

  console.log(`MOTIS ${motisVersion}`);
  const engineBytes = await downloadEngine();
  await mkdir(engineFolder, { recursive: true });
  if (target.name === 'windows') await extractForWindows(engineBytes);
  else await run('tar', ['-xjf', engineArchive, '-C', engineFolder, `./${target.program}`]);
  console.log('App');
  await buildApp();
  console.log('Cutting the region out of the street map');
  await clipMap(streetMap, regionMap, mapBounds);
  console.log('Import');
  await importData();
  const id = new Date().toISOString();
  await writeTexts(id);

  const engine = startEngine();
  try {
    await Promise.race([waitForEngine(address), failure(engine)]);
    await checkTimetable(address);
    await writeFile(join(folder, 'app', walksFile), JSON.stringify(await findWalks(address)));
    const nearby = await findNearbyWalks(address);
    await writeFile(join(folder, 'app', nearbyWalksFile), JSON.stringify(nearby));
    const served = await (await fetch(`${address}/build.txt`)).text();
    if (served.trim() !== id) throw new Error('The engine does not serve the app.');
  } finally {
    await stop(engine);
  }
  // Written by the import and by the run above; of no use to others.
  await rm(`${engineFolder}/data/logs`, { recursive: true, force: true });
  await rm(`${engineFolder}/data/timing.txt`, { force: true });

  console.log('Compressing: takes a minute');
  await compress();
  const { size } = await stat(archive);
  console.log(`Made ${archive}, ${Math.round(size / 1e6)} MB`);
}

async function compress(): Promise<void> {
  const file = basename(archive);
  if (target.name === 'windows') {
    // Comes with Windows. Not found by name alone: Git has another "tar", which makes no zips.
    const tar = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe');
    await run(tar, ['-a', '-c', '-f', file, name], 'release');
  } else {
    // Without the name of the user who made it.
    const owner = ['--owner=0', '--group=0', '--numeric-owner'];
    await run('tar', ['-I', 'xz -T0', ...owner, '-cf', file, name], 'release');
  }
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
  if (existsSync(engineArchive)) {
    const saved = new Uint8Array(await readFile(engineArchive));
    if (isGenuine(saved)) return saved;
  }
  const response = await fetch(target.engineUrl);
  if (!response.ok) throw new Error(`${target.engineUrl} returned ${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (!isGenuine(bytes)) throw new Error('MOTIS is not the expected file. It was not used.');
  await mkdir(dirname(engineArchive), { recursive: true });
  await writeFile(`${engineArchive}.part`, bytes);
  await rename(`${engineArchive}.part`, engineArchive);
  return bytes;
}

function isGenuine(bytes: Uint8Array): boolean {
  return createHash('sha256').update(bytes).digest('hex') === target.engineSha256;
}

/** Only the program and its libraries, not MOTIS's own web pages and map styles. */
async function extractForWindows(bytes: Uint8Array): Promise<void> {
  const files = unzipSync(bytes, { filter: (file) => /^[\w-]+\.(exe|dll)$/.test(file.name) });
  if (!files[target.program])
    throw new Error(`${target.program} is not where it was in the archive`);
  for (const [file, content] of Object.entries(files))
    await writeFile(join(engineFolder, file), content);
}

async function buildApp(): Promise<void> {
  // These go before what `.env.local` says.
  process.env.VITE_ROUTING_BASE_URL = '/';
  process.env.VITE_CAR_ROUTING_BASE_URL = '/';
  process.env.VITE_PACKAGE = '1';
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
  await run(resolve(program), ['import', '-c', settings, '-d', `${engineFolder}/data`]);
  await rm(settings);
}

async function writeTexts(id: string): Promise<void> {
  const { validTo } = JSON.parse(
    await readFile('data/processed/transit/meta.json', 'utf8'),
  ) as TransitMeta;
  const values = {
    id,
    version,
    port: String(port),
    made: finnishDay(finnishDate()),
    validTo: finnishDay(validTo),
    motisVersion,
    engineNote: target.engineNote,
    licence: await readFile('LICENSE', 'utf8'),
  };
  for (const from of templates)
    for (const file of await readdir(from)) {
      const template = await readFile(join(from, file), 'utf8');
      const text = fillTemplate(template, values, target.lineEnd);
      // The part that `Start.cmd` runs stays out of sight.
      const to = join(file.startsWith('open-') ? engineFolder : folder, file);
      await writeFile(to, text, { mode: file.endsWith('.sh') ? 0o755 : 0o644 });
    }
  await writeFile(`${folder}/app/build.txt`, `${id}\n`);
  console.log(`Timetables until ${validTo}`);
}

/** "2027-04-11" as "11.4.2027". */
function finnishDay(date: string): string {
  return date.split('-').map(Number).reverse().join('.');
}

/** As the start file does. */
function startEngine(): ChildProcess {
  return spawn(resolve(program), ['server', '-d', 'engine/data'], {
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
  const hasEnded = child.exitCode !== null || child.signalCode !== null;
  if (hasEnded || child.pid === undefined) return;
  const ended = new Promise((done) => child.once('exit', done));
  child.kill();
  await ended;
}

function run(command: string, parameters: readonly string[], cwd?: string): Promise<void> {
  return new Promise((done, reject) => {
    let output = '';
    const child = spawn(command, parameters, { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
    // Shown only when it fails: the import redraws its progress bars all the time.
    for (const stream of [child.stdout, child.stderr])
      stream.on('data', (data) => (output = (output + String(data)).slice(-4000)));
    child.on('error', reject);
    child.on('close', (code) =>
      code === 0 ? done() : reject(new Error(`${output}\n${command} failed (${code})`)),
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
