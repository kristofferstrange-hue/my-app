import { createApp } from './app';

// Worker entry. The app (middleware order, routes) is built in ./app.ts.
const app = createApp();

export default app;
