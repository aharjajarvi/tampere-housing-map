import type { ReachedStop, ReachQuery, RoutingProvider } from './types';

/**
 * Passes queries on one at a time, in order. The hosted service refuses some of
 * several requests that arrive at once.
 */
export class QueuedProvider implements RoutingProvider {
  readonly id: string;
  readonly attribution: string;
  readonly #provider: RoutingProvider;
  #last: Promise<unknown> = Promise.resolve();

  constructor(provider: RoutingProvider) {
    this.id = provider.id;
    this.attribution = provider.attribution;
    this.#provider = provider;
  }

  reachableStops(query: ReachQuery, signal?: AbortSignal): Promise<ReachedStop[]> {
    const result = this.#last.then(() => {
      // Cancelled while waiting: never sent.
      signal?.throwIfAborted();
      return this.#provider.reachableStops(query, signal);
    });
    // One failure must not stop those behind it.
    this.#last = result.catch(() => undefined);
    return result;
  }
}
