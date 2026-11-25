/** Response bodies of `GET /api/health` (docs/architecture.md §3). Shared by worker and client. */
export interface HealthOk {
  status: 'ok';
  db: 'ok';
  version: string;
}

export interface HealthDegraded {
  status: 'degraded';
  db: 'error';
}

export type HealthResponse = HealthOk | HealthDegraded;
