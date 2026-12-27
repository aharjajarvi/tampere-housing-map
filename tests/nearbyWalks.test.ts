import { cellToLatLng } from 'h3-js';
import { describe, expect, it, vi } from 'vitest';
import { buildNearbyWalks, type NearbyTargets } from '../pipeline/engine/nearby';
import type { Patches } from '../pipeline/score/nearby';
import type { Target } from '../pipeline/score/convert';
import { cellAt } from '../src/coverage/grid';
import type { LonLat } from '../src/geo';
import type { WalkProvider } from '../src/routing/types';
import { scoredServices, type ScoreCell } from '../src/score/types';
import { withWalks } from '../src/score/walks';
import { servicesAt400 } from './helpers';

const cell = cellAt([23.761, 61.4981]);
const [lat, lon] = cellToLatLng(cell);
/** So many metres north of the hexagon's centre. */
const north = (metres: number): LonLat => [lon, lat + metres / 111_195];

const shop = (name: string | null, metres: number): Target => ({
  type: 'grocery',
  name,
  position: north(metres),
});
const nothing = Object.fromEntries(
  scoredServices.map((type) => [type, []]),
) as unknown as NearbyTargets['services'];
const none: Patches = { nearest: () => null, edgesWithin: () => [] };

/** Everything but shops is next door or missing, so only shops are looked for. */
const home: ScoreCell = {
  cell,
  postalCode: '33100',
  residentialShare: 1,
  greenM: 0,
  forestM: null,
  lakeM: 130,
  services: {
    ...servicesAt400(),
    ...Object.fromEntries(
      scoredServices.map((type) => [type, { metres: 100, name: `Near ${type}` }]),
    ),
    grocery: { metres: 390, name: 'Over the railway' },
  },
};

const targets = (...groceries: Target[]): NearbyTargets => ({
  nature: { green: none, forest: none, lake: none },
  services: { ...nothing, grocery: groceries },
});

/** Seconds to each place, by its distance to the north in metres. */
function walker(seconds: Record<number, number>) {
  return vi.fn<WalkProvider['walkTimes']>(({ places }) =>
    Promise.resolve(places.map(([, at]) => seconds[Math.round((at - lat) * 111_195)] ?? null)),
  );
}

describe('buildNearbyWalks', () => {
  it('takes the shop with the shortest walk, not the nearest in a straight line', async () => {
    const walkTimes = walker({ 300: 1000, 400: 400 });
    const walks = await buildNearbyWalks(
      { walkTimes },
      [home],
      targets(shop('Over the railway', 300), shop('This side', 400)),
    );
    const [found] = withWalks([home], { madeFrom: '', ...walks });
    // 400 s at 1.2 m/s.
    expect(found?.services.grocery).toEqual({ metres: 480, name: 'This side' });
    expect(walkTimes).toHaveBeenCalledOnce();
  });

  it('looks further when a shop beyond the first look could be nearer on foot', async () => {
    const walkTimes = walker({ 300: 1500, 900: 800 });
    const walks = await buildNearbyWalks(
      { walkTimes },
      [home],
      targets(shop('Over the railway', 300), shop('Further', 900)),
    );
    const [found] = withWalks([home], { madeFrom: '', ...walks });
    expect(found?.services.grocery).toEqual({ metres: 960, name: 'Further' });
    expect(walkTimes).toHaveBeenCalledTimes(2);
  });

  it('keeps the estimates for what is next door, and where there is no way', async () => {
    const walkTimes = walker({});
    const walks = await buildNearbyWalks({ walkTimes }, [home], targets(shop('Cut off', 300)));
    expect(withWalks([home], { madeFrom: '', ...walks })).toEqual([home]);
    // Once as far as usual and once further.
    expect(walkTimes).toHaveBeenCalledTimes(2);
  });

  it('keeps a shop without a name nameless', async () => {
    const walks = await buildNearbyWalks(
      { walkTimes: walker({ 300: 300 }) },
      [home],
      targets(shop(null, 300)),
    );
    const [found] = withWalks([home], { madeFrom: '', ...walks });
    expect(found?.services.grocery).toEqual({ metres: 360, name: null });
  });

  it('keeps the estimate for what was not scored when the file was made', async () => {
    const { metres, ...rest } = await buildNearbyWalks(
      { walkTimes: walker({ 300: 300 }) },
      [home],
      targets(shop('Shop', 300)),
    );
    const older = { ...metres, beach: undefined };
    const [found] = withWalks([home], { madeFrom: '', ...rest, metres: older });
    expect(found?.services.grocery.metres).toBe(360);
    expect(found?.services.beach).toEqual(home.services.beach);
  });

  it('leaves a hexagon that the walks do not know as it was', async () => {
    const walks = await buildNearbyWalks({ walkTimes: walker({}) }, [], targets());
    expect(withWalks([home], { madeFrom: '', ...walks })).toEqual([home]);
  });
});
