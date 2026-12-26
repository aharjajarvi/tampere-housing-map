import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  fillTemplate,
  motisVersion,
  port,
  targets,
  toPackageSettings,
} from '../pipeline/package/settings';
import { createWalkProvider, describeServer, resolveServer } from '../src/routing/create';

describe('the engine in the package', () => {
  const docker = readFileSync('routing-engine/config.yml', 'utf8').replace(/\r\n/g, '\n');

  it('is the version that runs in Docker', () => {
    const compose = readFileSync('routing-engine/compose.yaml', 'utf8');
    expect(compose).toContain(`ghcr.io/motis-project/motis:${motisVersion}@`);
    for (const target of Object.values(targets))
      expect(target.engineUrl).toContain(`/v${motisVersion}/`);
  });

  it('answers on this computer only, serves the app and has no absolute paths', () => {
    const settings = toPackageSettings(docker);
    expect(settings).toContain(`  host: 127.0.0.1\n  port: ${port}\n  web_folder: app\n`);
    expect(settings).toContain('osm: motis-data/input/finland.osm.pbf');
    expect(settings).not.toMatch(/: \//);
    // The rest is as in Docker.
    expect(settings).toContain('onetomany_max_many: 20000');
  });

  it('is not made from settings that have changed beyond recognition', () => {
    expect(() => toPackageSettings(docker.replace('port: 8080', 'port: 80'))).toThrow('port: 8080');
    expect(() => toPackageSettings(`${docker}\nfares: /input/fares.zip\n`)).toThrow('unknown');
  });
});

describe('fillTemplate', () => {
  it('puts values in place and ends lines as the system does', () => {
    const values = { x: '$1' };
    expect(fillTemplate('a {{x}}\nb\r\n', values, '\r\n')).toBe('a $1\r\nb\r\n');
    expect(fillTemplate('a {{x}}\nb\r\n', values, '\n')).toBe('a $1\nb\n');
  });

  it('fails when a value is missing', () => {
    expect(() => fillTemplate('{{x}}', {}, '\n')).toThrow('{{x}}');
  });
});

describe('resolveServer', () => {
  const page = `http://127.0.0.1:${port}/#map=12`;

  it('takes "/" as the server the page came from, an engine of one’s own', () => {
    const server = resolveServer('/', page) ?? '';
    expect(server).toBe(`http://127.0.0.1:${port}/`);
    expect(describeServer(server).place).toBe('this-computer');
    expect(createWalkProvider(server)).not.toBeNull();
  });

  it('keeps other addresses, and knows when none is set', () => {
    expect(resolveServer('https://api.transitous.org', page)).toBe('https://api.transitous.org/');
    expect(resolveServer('', page)).toBeNull();
    expect(resolveServer(undefined, page)).toBeNull();
  });
});
