import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { loadEnvFile } from 'node:process';
import type { Client } from 'pg';
import { detailSchema } from '../shared/catalog.js';
import { databaseUrl } from '../apps/api/src/config.js';

export function ownerUrl(): URL {
  if (!process.env.MIGRATION_DATABASE_URL) loadEnvFile('.starsea/db.env');
  if (!process.env.MIGRATION_DATABASE_URL) throw new Error('Missing MIGRATION_DATABASE_URL');
  return new URL(process.env.MIGRATION_DATABASE_URL);
}

export function checkLocalDb(url: URL) {
  if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
      !/^\/starsea_(dev|test)(_[a-f0-9]+)?$/.test(url.pathname)) {
    throw new Error('Local configuration required. Only starsea_dev and isolated test databases are supported.');
  }
}

export async function migrate(client: Client) {
  await client.query('SELECT pg_advisory_xact_lock(4310, 1)');
  await client.query(`CREATE SCHEMA IF NOT EXISTS catalog;
    CREATE TABLE IF NOT EXISTS catalog.schema_migrations (
      name text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now()
    )`);
  const files = (await readdir('db/migrations')).filter(name => /^\d+_.+\.sql$/.test(name)).sort();
  for (const name of files) {
    const sql = (await readFile('db/migrations/' + name, 'utf8')).replaceAll('\r\n', '\n');
    const checksum = createHash('sha256').update(sql).digest('hex');
    const { rows } = await client.query('SELECT checksum FROM catalog.schema_migrations WHERE name = $1', [name]);
    if (rows.length) {
      if (rows[0].checksum !== checksum) throw new Error('Applied migration changed: ' + name);
      continue;
    }
    await client.query(sql);
    await client.query('INSERT INTO catalog.schema_migrations (name, checksum) VALUES ($1, $2)', [name, checksum]);
  }
}

// Provision a limited local login once. Re-running never rotates an existing role's password.
export async function grantReader(client: Client) {
  const reader = new URL(databaseUrl());
  if (reader.username !== 'starsea_api' || !reader.password) throw new Error('Expected local starsea_api login');
  const roles = await client.query("SELECT 1 FROM pg_roles WHERE rolname = 'starsea_api'");
  if (!roles.rowCount) {
    const { rows } = await client.query("SELECT format('CREATE ROLE starsea_api LOGIN PASSWORD %L', $1::text) AS sql",
      [decodeURIComponent(reader.password)]);
    await client.query(rows[0].sql);
  }
  await client.query(`GRANT USAGE ON SCHEMA catalog TO starsea_api;
    GRANT SELECT ON catalog.public_creators, catalog.public_plans, catalog.public_avatars TO starsea_api`);
}

export async function seedCatalog(client: Client) {
  const fixture = detailSchema.array().parse(JSON.parse(await readFile('db/fixtures/catalog.json', 'utf8')));
  await client.query('SELECT pg_advisory_xact_lock(4310, 2)');
  let inserted = 0;
  for (const [index, { creator: c, intro, plans }] of fixture.entries()) {
    const result = await client.query(`INSERT INTO catalog.creators
      (id, slug, name, name_en, title, intro, tags, content, mood, format, portrait_url,
       portrait_x, theme, joined_on, featured_order, sample_member_count, status)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,'published')
      ON CONFLICT (id) DO NOTHING`,
    [c.id, c.slug, c.name, c.nameEn, c.title, intro, c.tags, c.content, c.mood, c.format,
      c.portraitUrl, c.portraitX, c.theme, c.joinedOn, index, c.memberCount]);
    if (!result.rowCount) continue;
    inserted++;
    for (const [position, plan] of plans.entries()) {
      await client.query(`INSERT INTO catalog.plans (id, creator_id, display_order, current_version_id)
        VALUES ($1,$2,$3,$4)`, [plan.planId, c.id, position + 1, plan.id]);
      await client.query(`INSERT INTO catalog.plan_versions (id, plan_id, revision, name, amount_twd, description, benefits)
        VALUES ($1,$2,1,$3,$4,$5,$6)`, [plan.id, plan.planId, plan.name, plan.amountTwd, plan.description, plan.benefits]);
    }
  }
  return inserted;
}
