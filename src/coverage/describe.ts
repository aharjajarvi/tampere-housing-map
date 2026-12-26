import { strings } from '../strings';
import type { TravelTime } from './compute';

export function describe({ seconds, transfers }: TravelTime): string {
  const minutes = strings.minutes(Math.ceil(seconds / 60));
  return transfers === null
    ? strings.onFoot(minutes)
    : strings.byTransit(minutes, strings.transfers(transfers));
}
