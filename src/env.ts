/** Browser-side settings that can be overridden in `.env.local`. */
import { services } from './config';

export const routingBaseUrl: string =
  import.meta.env.VITE_ROUTING_BASE_URL || services.defaultRoutingBaseUrl;

/** An engine of one's own for car times. Without it they are not offered. */
export const carRoutingBaseUrl: string | null = import.meta.env.VITE_CAR_ROUTING_BASE_URL || null;
