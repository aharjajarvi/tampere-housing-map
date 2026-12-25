/** Browser-side settings that can be overridden in `.env.local`. */
import { services } from './config';

export const routingBaseUrl: string =
  import.meta.env.VITE_ROUTING_BASE_URL || services.defaultRoutingBaseUrl;
