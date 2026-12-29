import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import type { Client } from 'pg';
import { writerUrl } from '../apps/api/src/config.js';
import { hashPassword } from '../apps/api/src/password.js';

export async function grantWriter(client: Client) {
  const login = new URL(writerUrl());
  if (login.username !== 'starsea_writer' || !login.password) throw new Error('Expected starsea_writer login');
  const roles = await client.query("SELECT 1 FROM pg_roles WHERE rolname = 'starsea_writer'");
  if (!roles.rowCount) {
    const { rows } = await client.query("SELECT format('CREATE ROLE starsea_writer LOGIN PASSWORD %L', $1::text) AS sql",
      [decodeURIComponent(login.password)]);
    await client.query(rows[0].sql);
  }
  await client.query(`GRANT USAGE ON SCHEMA catalog, identity TO starsea_writer;
    GRANT SELECT ON identity.accounts, catalog.public_creators, catalog.public_plans TO starsea_writer;
    GRANT SELECT, INSERT, DELETE ON identity.sessions TO starsea_writer;
    GRANT SELECT (id, status), UPDATE (title, intro) ON catalog.creators TO starsea_writer;
    GRANT SELECT, INSERT, UPDATE (current_version_id, retired_at, display_order) ON catalog.plans TO starsea_writer;
    GRANT SELECT, INSERT ON catalog.plan_versions, catalog.publication_log TO starsea_writer`);
}

const accounts = [
  ['admin', '平台管理員', 'admin'], ['fan', '小星星', 'fan'],
  ['mio', '星野澪', 'creator'], ['nagi', '森野凪', 'creator'], ['yuzu', '日向柚', 'creator'],
];

export function localPasswords() {
  const file = '.starsea/accounts.txt';
  if (!existsSync(file)) {
    const lines = accounts.map(([name]) => name + '\t' + randomBytes(15).toString('base64url'));
    writeFileSync(file, lines.join('\n') + '\n', { mode: 0o600, flag: 'wx' });
  }
  return Object.fromEntries(readFileSync(file, 'utf8').trim().split(/\r?\n/).map(line => line.split('\t')));
}

// Local fixtures only. Re-running setup must never reset passwords or reassign an account.
export async function seedAccounts(client: Client, passwords: Record<string, string>) {
  await client.query('SELECT pg_advisory_xact_lock(4310, 3)');
  for (const [name, display, role] of accounts) {
    if ((await client.query('SELECT 1 FROM identity.accounts WHERE username=$1', [name])).rowCount) continue;
    if (!passwords[name] || passwords[name].length < 16) throw new Error('Incomplete local account configuration');
    await client.query(`INSERT INTO identity.accounts (username, display_name, role, password_hash, creator_id)
      VALUES ($1, $2, $3, $4, CASE WHEN $3 = 'creator' THEN (SELECT id FROM catalog.creators WHERE slug=$1) END)`,
    [name, display, role, await hashPassword(passwords[name])]);
  }
}
