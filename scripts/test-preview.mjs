// Run the built frontend and API together on temporary loopback ports.
import { preview } from 'vite';
import pg from 'pg';
import { randomUUID } from 'node:crypto';
import { checkIdentity } from './identity-test.mjs';
import { checkCommunity } from './community-test.mjs';
import { createApp } from '../apps/api/dist/apps/api/src/app.js';
import { databaseUrl, writerUrl } from '../apps/api/dist/apps/api/src/config.js';
import { checkLocalDb, ownerUrl, migrate, grantReader, seedCatalog } from '../apps/api/dist/db/catalog.js';
import { grantWriter, seedAccounts } from '../apps/api/dist/db/identity.js';

const sources = [ownerUrl(), new URL(databaseUrl()), new URL(writerUrl())];
for (const source of sources) {
  checkLocalDb(source);
  if (source.host !== sources[0].host) throw new Error('Expected one local DB server');
}
const maintenance = new pg.Client({ connectionString: sources[0].href });
const temp = 'starsea_test_' + randomUUID().replaceAll('-', '');
for (const source of sources) source.pathname = '/' + temp;
const [owner, db, writer] = sources.map(source => new pg.Pool({ connectionString: source.href, connectionTimeoutMillis: 3000 }));
const passwords = Object.fromEntries(['fan', 'fan2', 'admin', 'mio', 'nagi', 'yuzu'].map(name => [name, randomUUID()]));
const api = createApp(db, writer);
let site;
let created = false;
try {
  await maintenance.connect();
  await maintenance.query('CREATE DATABASE ' + temp);
  created = true;
  const client = await owner.connect();
  try {
    await client.query('BEGIN');
    await migrate(client);
    await grantReader(client);
    await grantWriter(client);
    await seedCatalog(client);
    await seedAccounts(client, passwords);
    await client.query('COMMIT');
  } finally { client.release(true); }
  const target = await api.listen({ host: '127.0.0.1', port: 0 });
  site = await preview({
    configFile: false,
    preview: { host: '127.0.0.1', port: 0, proxy: { '/v1': { target, changeOrigin: false } } },
  });
  process.env.STARSEA_TEST_URL = 'http://127.0.0.1:' + site.httpServer.address().port + '/';
  await import('./catalog-test.mjs');
  await checkIdentity(process.env.STARSEA_TEST_URL, passwords);
  await checkCommunity(process.env.STARSEA_TEST_URL, passwords, owner);
} finally {
  if (site) await site.close();
  await api.close();
  await Promise.all([owner.end(), db.end(), writer.end()]);
  try {
    if (created) await maintenance.query('DROP DATABASE ' + temp);
  } finally { await maintenance.end(); }
}
