import { z } from 'zod';

/**
 * The one place the app imports Zod from (ADR-0001 Amendment 1, TASK-0007). Always
 * `import { z } from '<...>/shared/zod'`, never from 'zod' directly.
 *
 * `jitless`: by default Zod probes `new Function('')` to compile fast object parsers. Our CSP
 * (`script-src 'self'`, no 'unsafe-eval') blocks that, and the browser reports a CSP violation
 * even though Zod catches the error (the e2e `cspViolations` fixture fails on it). workerd
 * forbids eval too. Jitless parsing is plenty fast for our small bodies.
 */
z.config({ jitless: true });

export { z };
export type { ZodError, ZodType } from 'zod';
