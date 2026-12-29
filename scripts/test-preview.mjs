// Run the built frontend and API together on temporary loopback ports.
import { preview } from 'vite';
import pg from 'pg';
import { createApp } from '../apps/api/dist/apps/api/src/app.js';
import { databaseUrl } from '../apps/api/dist/apps/api/src/config.js';

const db = new pg.Pool({ connectionString: databaseUrl(), connectionTimeoutMillis: 3000 });
const api = createApp(db);
let site;
try {
  const target = await api.listen({ host: '127.0.0.1', port: 0 });
  site = await preview({
    configFile: false,
    preview: { host: '127.0.0.1', port: 0, proxy: { '/v1': target } },
  });
  process.env.STARSEA_TEST_URL = 'http://127.0.0.1:' + site.httpServer.address().port + '/';
  await import('./catalog-test.mjs');
} finally {
  if (site) await site.close();
  await api.close();
  await db.end();
}
