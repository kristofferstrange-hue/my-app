import { Hono } from 'hono';
import { httpsOnly } from './middleware/https-only';
import { health } from './routes/health';

// Worker entry. The Worker runs first for every path (`assets.run_worker_first: true` in
// wrangler.jsonc, BUG-0002). Hono serves /api/*; everything else is passed to the static assets
// through the ASSETS binding, which applies the SPA fallback (see docs/architecture.md).
const app = new Hono<{ Bindings: Env }>();

// Must stay first: plain http:// is redirected or refused before anything else runs.
app.use('*', httpsOnly());

app.route('/api/health', health);

app.all('/api/*', (c) => c.json({ error: { code: 'NOT_FOUND' } }, 404));

app.all('*', (c) => c.env.ASSETS.fetch(c.req.raw));

export default app;
