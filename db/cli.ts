import pg from 'pg';
import { grantWriter, localPasswords, seedAccounts } from './identity.js';
import { checkLocalDb, grantReader, migrate, ownerUrl, seedCatalog } from './catalog.js';

const action = process.argv[2];
if (action !== 'migrate' && action !== 'seed') throw new Error('Expected migrate or seed');
const url = ownerUrl();
checkLocalDb(url);
const client = new pg.Client({ connectionString: url.href, connectionTimeoutMillis: 5000 });
try {
  await client.connect();
  await client.query('BEGIN');
  if (action === 'migrate') {
    await migrate(client);
    await grantReader(client);
    await grantWriter(client);
  } else {
    const added = await seedCatalog(client);
    await seedAccounts(client, localPasswords());
    console.log('New creators:', added);
  }
  await client.query('COMMIT');
  const result = await client.query(`SELECT
    (SELECT count(*)::int FROM catalog.public_creators) AS creators,
    (SELECT count(*)::int FROM catalog.public_plans) AS plans`);
  console.log(action, 'complete', result.rows[0]);
} catch (error) {
  await client.query('ROLLBACK').catch(() => {});
  console.error('Catalog setup failed', error instanceof Error ? error.message : 'database error');
  process.exitCode = 1;
} finally {
  await client.end();
}
