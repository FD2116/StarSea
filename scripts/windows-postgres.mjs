// Optional native Windows development database. No Windows service or global PATH changes.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import pg from 'pg';
import './local-config.mjs';

const action = process.argv[2] ?? 'start';
if (process.platform !== 'win32' || !['start', 'stop', 'status'].includes(action)) {
  throw new Error('Usage on Windows: node scripts/windows-postgres.mjs [start|stop|status]');
}
// initdb on Windows can fail when the absolute directory contains non-ASCII characters.
const home = process.env.STARSEA_PG_HOME ?? join(process.env.LOCALAPPDATA, 'StarSea', 'Postgres17');
const bin = process.env.PG_BIN ?? join(home, 'native', 'bin');
const data = join(home, 'data');
if (!existsSync(join(bin, 'pg_ctl.exe'))) throw new Error('Set PG_BIN to the PostgreSQL 17 bin directory.');
mkdirSync(home, { recursive: true });
const config = parseEnv(readFileSync('.starsea/db.env', 'utf8'));

function run(name, args, allowStopped = false) {
  // The server outlives pg_ctl. It must not inherit Node's output pipes.
  const result = spawnSync(join(bin, name + '.exe'), args, {
    cwd: home, windowsHide: true, encoding: 'utf8', stdio: args[0] === 'start' ? 'ignore' : 'pipe',
  });
  if (result.error) throw result.error;
  if (allowStopped && result.status === 3) return false;
  if (result.status !== 0) throw new Error(result.stderr || result.stdout || name + ' failed. Check postgres.log in ' + home);
  return true;
}

if (action === 'start' && !existsSync(join(data, 'PG_VERSION'))) {
  const passwordFile = join(home, 'initdb-' + process.pid);
  writeFileSync(passwordFile, config.POSTGRES_PASSWORD + '\n', { flag: 'wx', mode: 0o600 });
  try {
    run('initdb', ['-D', data, '-U', config.POSTGRES_USER, '--pwfile=' + passwordFile,
      '--locale=C', '--encoding=UTF8', '--auth=scram-sha-256']);
  } finally {
    unlinkSync(passwordFile);
  }
}

const running = existsSync(join(data, 'PG_VERSION')) && run('pg_ctl', ['status', '-D', data], true);
if (action === 'start') {
  if (!running) run('pg_ctl', ['start', '-D', data, '-l', join(home, 'postgres.log'),
    '-o', '-h 127.0.0.1 -p 55432', '-w', '-t', '30']);
  const url = new URL(config.MIGRATION_DATABASE_URL);
  url.pathname = '/postgres';
  const db = new pg.Client({ connectionString: url.href, connectionTimeoutMillis: 5000 });
  await db.connect();
  try {
    const exists = await db.query("SELECT 1 FROM pg_database WHERE datname = 'starsea_dev'");
    if (!exists.rowCount) await db.query('CREATE DATABASE starsea_dev');
    console.log('PostgreSQL ready at 127.0.0.1:55432/starsea_dev');
  } finally {
    await db.end();
  }
} else if (action === 'stop' && running) {
  run('pg_ctl', ['stop', '-D', data, '-m', 'fast', '-w']);
  console.log('PostgreSQL stopped.');
} else {
  console.log(running ? 'PostgreSQL running' : 'PostgreSQL stopped');
}
