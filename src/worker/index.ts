import { Hono } from 'hono';

// PLACEHOLDER Worker entry (TASK-0001) so build/test/deploy work end to end.
// The walking skeleton (TASK-0002) replaces this with the real routes (/api/health, ...).
// Everything that is not /api/* is served from static assets (see wrangler.jsonc).
const app = new Hono<{ Bindings: Env }>();

app.all('/api/*', (c) => c.json({ error: { code: 'NOT_FOUND' } }, 404));

export default app;
