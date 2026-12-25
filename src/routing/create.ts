import { attributions } from '../config';
import { MotisProvider } from './MotisProvider';
import { QueuedProvider } from './QueuedProvider';
import type { RoutingProvider } from './types';

/** The provider for a MOTIS server: the hosted Transitous service, or one of one's own. */
export function createRoutingProvider(baseUrl: string): RoutingProvider {
  const { hostname } = new URL(baseUrl);
  const isHosted = hostname === 'transitous.org' || hostname.endsWith('.transitous.org');
  if (isHosted) {
    // Refuses some of several requests at once.
    return new QueuedProvider(new MotisProvider({ baseUrl, attribution: attributions.transitous }));
  }
  return new MotisProvider({
    baseUrl,
    attribution: attributions.ownRouting,
    hasRoutedTransfers: true,
  });
}
