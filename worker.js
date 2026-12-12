import { onRequestGet } from './functions/api/weather.js';

// Cloudflare serves matching static assets before invoking the Worker.
export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname !== '/api/weather') {
      return new Response('Not found', { status: 404 });
    }
    if (request.method !== 'GET') {
      return new Response(null, { status: 405, headers: { Allow: 'GET' } });
    }
    return onRequestGet({ env });
  },
};
