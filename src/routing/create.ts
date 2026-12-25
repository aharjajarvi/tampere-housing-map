import { attributions } from '../config';
import { MotisProvider } from './MotisProvider';
import { QueuedProvider } from './QueuedProvider';
import type { RoutingProvider } from './types';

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

function isHosted(baseUrl: string): boolean {
  const { hostname } = new URL(baseUrl);
  return hostname === 'transitous.org' || hostname.endsWith('.transitous.org');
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
