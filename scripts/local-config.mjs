import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';

// Files live outside the public directory. Only the migration tool reads both.
mkdirSync('.starsea', { recursive: true, mode: 0o700 });
const owner = '.starsea/db.env';
const reader = '.starsea/api.env';
if (existsSync(owner) !== existsSync(reader)) {
  throw new Error('Incomplete .starsea configuration. Restore the missing file before starting.');
}
if (!existsSync(owner)) {
  const dbPassword = randomBytes(24).toString('hex');
  const apiPassword = randomBytes(24).toString('hex');
  const location = '127.0.0.1:55432/starsea_dev';
  const options = { mode: 0o600, flag: 'wx' };
  writeFileSync(owner, [
    'POSTGRES_USER=starsea_owner',
    'POSTGRES_PASSWORD=' + dbPassword,
    'MIGRATION_DATABASE_URL=postgresql://starsea_owner:' + dbPassword + '@' + location,
    '',
  ].join('\n'), options);
  writeFileSync(reader, 'DATABASE_URL=postgresql://starsea_api:' + apiPassword + '@' + location + '\n', options);
  console.log('Created local PostgreSQL configuration under .starsea/');
}
