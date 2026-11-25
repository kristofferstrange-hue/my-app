import { Hono } from 'hono';
import { health } from './routes/health';

// Worker entry. Hono serves /api/*; everything else is served from static assets with the
// SPA fallback (see wrangler.jsonc `assets` and docs/architecture.md).
const app = new Hono<{ Bindings: Env }>();

app.route('/api/health', health);

app.all('/api/*', (c) => c.json({ error: { code: 'NOT_FOUND' } }, 404));

export default app;
