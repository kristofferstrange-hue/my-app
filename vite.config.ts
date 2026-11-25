import { cloudflare } from '@cloudflare/vite-plugin';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { appVersion } from './config/app-version.ts';

// The Cloudflare plugin runs the Worker (src/worker) in workerd during `vite dev` / `vite preview`
// and builds both the SPA (dist/client) and the Worker (dist/<worker>) on `vite build`.
// The wrangler environment is chosen with CLOUDFLARE_ENV at build time (see wrangler.jsonc).
export default defineConfig({
  plugins: [react(), cloudflare()],
  define: {
    __APP_VERSION__: JSON.stringify(appVersion()),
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
