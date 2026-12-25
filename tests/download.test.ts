// @vitest-environment node
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { downloadIfChanged } from '../pipeline/download';

const url = 'https://example.test/feed.zip';
const fetchMock = vi.fn<typeof fetch>();
let dir: string;
let file: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'download-test-'));
  file = join(dir, 'raw', 'feed.zip');
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(async () => {
  vi.unstubAllGlobals();
  await rm(dir, { recursive: true });
});

function requestHeaders(call: number): Headers {
  return new Headers(fetchMock.mock.calls[call]?.[1]?.headers);
}

it('downloads once, then sends the validators and keeps the file on 304', async () => {
  fetchMock.mockResolvedValueOnce(new Response('one', { headers: { etag: '"a"' } }));
  expect(await downloadIfChanged(url, file)).toBe('downloaded');
  expect(requestHeaders(0).get('if-none-match')).toBeNull();

  fetchMock.mockResolvedValueOnce(new Response(null, { status: 304 }));
  expect(await downloadIfChanged(url, file)).toBe('unchanged');
  expect(requestHeaders(1).get('if-none-match')).toBe('"a"');
  expect(await readFile(file, 'utf8')).toBe('one');
});

it('replaces the file when the server has a new version', async () => {
  fetchMock.mockResolvedValueOnce(new Response('one', { headers: { etag: '"a"' } }));
  await downloadIfChanged(url, file);
  fetchMock.mockResolvedValueOnce(new Response('two', { headers: { etag: '"b"' } }));
  expect(await downloadIfChanged(url, file)).toBe('downloaded');
  expect(await readFile(file, 'utf8')).toBe('two');
});

it('reuses a recent copy without asking when told to', async () => {
  fetchMock.mockResolvedValueOnce(new Response('one'));
  await downloadIfChanged(url, file, { keepForDays: 7 });
  expect(await downloadIfChanged(url, file, { keepForDays: 7 })).toBe('unchanged');
  expect(fetchMock).toHaveBeenCalledOnce();

  vi.useFakeTimers({ now: Date.now() + 8 * 24 * 60 * 60 * 1000, toFake: ['Date'] });
  fetchMock.mockResolvedValueOnce(new Response('two'));
  expect(await downloadIfChanged(url, file, { keepForDays: 7 })).toBe('downloaded');
  vi.useRealTimers();
});

it('keeps the old file and fails when the server returns an error', async () => {
  fetchMock.mockResolvedValueOnce(new Response('one'));
  await downloadIfChanged(url, file);
  fetchMock.mockResolvedValueOnce(new Response('oops', { status: 500 }));
  await expect(downloadIfChanged(url, file)).rejects.toThrow('500');
  expect(await readFile(file, 'utf8')).toBe('one');
});

it('posts a body, and downloads again when the body changes', async () => {
  const options = { keepForDays: 7, body: '{"a":1}' };
  fetchMock.mockResolvedValueOnce(new Response('one'));
  await downloadIfChanged(url, file, options);
  expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({ method: 'POST', body: '{"a":1}' });
  expect(await downloadIfChanged(url, file, options)).toBe('unchanged');
  fetchMock.mockResolvedValueOnce(new Response('two'));
  expect(await downloadIfChanged(url, file, { ...options, body: '{}' })).toBe('downloaded');
});
