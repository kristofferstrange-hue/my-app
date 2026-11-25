import { Hono } from 'hono';
import { httpsOnly } from './middleware/https-only';
import { securityHeaders } from './middleware/security-headers';
import { health } from './routes/health';

// Worker entry. The Worker runs first for every path (`assets.run_worker_first: true` in
// wrangler.jsonc, BUG-0002). Hono serves /api/*; everything else is passed to the static assets
// through the ASSETS binding, which applies the SPA fallback (see docs/architecture.md).
const app = new Hono<{ Bindings: Env }>();

// Outermost: sets the security headers (TASK-0008) on the final response of everything below,
// including the http redirect, ASSETS responses and error responses.
app.use('*', securityHeaders());

// Before every route: plain http:// is redirected or refused before anything else runs (BUG-0002).
app.use('*', httpsOnly());

app.route('/api/health', health);

app.all('/api/*', (c) => c.json({ error: { code: 'NOT_FOUND' } }, 404));

app.all('*', (c) => c.env.ASSETS.fetch(c.req.raw));

export default app;
