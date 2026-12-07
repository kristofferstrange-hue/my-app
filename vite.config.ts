import { cloudflare } from '@cloudflare/vite-plugin';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { appVersion } from './config/app-version.ts';
import { previewLocalesOn } from './config/preview-locales.ts';

// The Cloudflare plugin runs the Worker (src/worker) in workerd during `vite dev` / `vite preview`
// and builds both the SPA (dist/client) and the Worker (dist/<worker>) on `vite build`.
// The wrangler environment is chosen with CLOUDFLARE_ENV at build time (see wrangler.jsonc).
export default defineConfig({
  plugins: [react(), cloudflare()],
  define: {
    __APP_VERSION__: JSON.stringify(appVersion()),
    // ENH-0041: preview languages (French until TASK-0046) on local/CI/staging, off on production.
    __PREVIEW_LOCALES_ON__: JSON.stringify(previewLocalesOn(process.env)),
  },
  server: {
    port: 5173,
    strictPort: true,
  },
  preview: {
    port: 4173,
    strictPort: true,
  },
});
