/** Browser-side settings that can be overridden in `.env.local`. */
import { services } from './config';
import { resolveServer } from './routing/create';

export const routingBaseUrl: string =
  resolveServer(import.meta.env.VITE_ROUTING_BASE_URL, location.href) ??
  services.defaultRoutingBaseUrl;

/** An engine of one's own for car times. Without it they are not offered. */
export const carRoutingBaseUrl: string | null = resolveServer(
  import.meta.env.VITE_CAR_ROUTING_BASE_URL,
  location.href,
);

/** Set when the package is made (spec section 6.9). */
export const isPackage = import.meta.env.VITE_PACKAGE === '1';
