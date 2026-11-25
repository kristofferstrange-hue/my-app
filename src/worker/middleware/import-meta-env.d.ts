// Vite replaces `import.meta.env.DEV` statically in the Worker bundle: `true` under `vite dev`,
// `false` in every `vite build` (local preview, staging, production). Only the flag the
// security-headers middleware needs is declared, so the Worker does not pull in `vite/client`.
interface ImportMetaEnv {
  readonly DEV: boolean;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
