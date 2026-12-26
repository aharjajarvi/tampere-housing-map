import { attributions } from '../attributions';
import { MotisProvider } from './MotisProvider';
import { MotisTripProvider } from './MotisTripProvider';
import { MotisWalkProvider } from './MotisWalkProvider';
import { QueuedProvider } from './QueuedProvider';
import type { RoutingProvider, TripProvider, WalkProvider } from './types';

/** The provider for a MOTIS server: the hosted Transitous service, or one of one's own. */
export function createRoutingProvider(baseUrl: string): RoutingProvider {
  if (isHosted(baseUrl)) {
    // Refuses some of several requests at once.
    return new QueuedProvider(new MotisProvider({ baseUrl, attribution: attributions.transitous }));
  }
  return new MotisProvider({
    baseUrl,
    attribution: attributions.ownRouting,
    hasRoutedTransfers: true,
  });
}

/** Null for the hosted service, which is not asked for single trips (spec section 6.2). */
export function createTripProvider(baseUrl: string): TripProvider | null {
  return isHosted(baseUrl)
    ? null
    : new MotisTripProvider({ baseUrl, attribution: attributions.ownRouting });
}

/** Null for the hosted service, where walks are estimated (spec section 6.3). */
export function createWalkProvider(baseUrl: string): WalkProvider | null {
  return isHosted(baseUrl) ? null : new MotisWalkProvider({ baseUrl });
}

function isHosted(baseUrl: string): boolean {
  const { hostname } = new URL(baseUrl);
  return hostname === 'transitous.org' || hostname.endsWith('.transitous.org');
}

/**
 * The address of a server from a setting; null when it is not set. "/" means the server the
 * page came from: in the package, the engine serves the app too (spec section 6.9).
 */
export function resolveServer(setting: string | undefined, page: string): string | null {
  return setting ? new URL(setting, page).href : null;
}

/** Where a routing server runs, for telling the user which one is in use. */
export interface RoutingServer {
  readonly host: string;
  readonly place: 'hosted' | 'this-computer' | 'elsewhere';
}

export function describeServer(baseUrl: string): RoutingServer {
  const { host, hostname } = new URL(baseUrl);
  const isLocal = ['localhost', '127.0.0.1', '[::1]'].includes(hostname);
  return { host, place: isHosted(baseUrl) ? 'hosted' : isLocal ? 'this-computer' : 'elsewhere' };
}
