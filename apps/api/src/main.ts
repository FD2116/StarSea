import pg from 'pg';
import { createApp } from './app.js';
import { databaseUrl, writerUrl } from './config.js';

const pool = new pg.Pool({
  connectionString: databaseUrl(), max: 8, connectionTimeoutMillis: 3000,
  idleTimeoutMillis: 30000, statement_timeout: 5000, application_name: 'starsea-api',
});
const writer = new pg.Pool({
  connectionString: writerUrl(), max: 6, connectionTimeoutMillis: 3000, statement_timeout: 5000,
  idle_in_transaction_session_timeout: 10000, application_name: 'starsea-workspace',
});
const app = createApp(pool, writer, true);
writer.on('error', () => app.log.warn('PostgreSQL workspace client disconnected'));
pool.on('error', () => app.log.warn('PostgreSQL idle client disconnected'));
app.addHook('onClose', async () => { await Promise.all([pool.end(), writer.end()]); });
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => { void app.close(); });
}
await app.listen({ host: '127.0.0.1', port: 4310 });
