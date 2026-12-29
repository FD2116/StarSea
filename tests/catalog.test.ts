import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import pg from 'pg';
import { createApp } from '../apps/api/src/app.js';
import { databaseUrl, writerUrl } from '../apps/api/src/config.js';
import { grantWriter } from '../db/identity.js';
import { checkLocalDb, grantReader, migrate, ownerUrl, seedCatalog } from '../db/catalog.js';
import { detailSchema } from '../shared/catalog.js';
import { verifyAccess } from './identity.js';

const fixture = detailSchema.array().parse(JSON.parse(await readFile('db/fixtures/catalog.json', 'utf8')));
const mio = fixture[0];
const base = '/v1/creators';
const first = base + '/' + mio.creator.id;

test('PostgreSQL catalog', async t => {
  const admin = ownerUrl();
  const reader = new URL(databaseUrl());
  checkLocalDb(admin);
  checkLocalDb(reader);
  assert.equal(admin.host, reader.host);
  assert.equal(reader.username, 'starsea_api');
  const maintenance = new pg.Client({ connectionString: admin.href });
  await maintenance.connect();
  // Only this run's newly created database is eligible for cleanup.
  const temporary = 'starsea_test_' + randomUUID().replaceAll('-', '');
  try {
    await maintenance.query('CREATE DATABASE ' + temporary);
  } catch (error) {
    await maintenance.end();
    throw error;
  }
  admin.pathname = reader.pathname = '/' + temporary;
  const owner = new pg.Client({ connectionString: admin.href });
  const pool = new pg.Pool({ connectionString: reader.href, max: 2 });
  const writerDb = new URL(writerUrl());
  checkLocalDb(writerDb);
  assert.equal(writerDb.host, reader.host);
  writerDb.pathname = reader.pathname;
  const writer = new pg.Pool({ connectionString: writerDb.href, max: 2 });
  const app = createApp(pool, writer);
  t.after(async () => {
    await app.close();
    await pool.end();
    await writer.end();
    await owner.end();
    try {
      await maintenance.query('DROP DATABASE ' + temporary);
    } finally {
      await maintenance.end();
    }
  });
  await owner.connect();
  const get = async (url: string, status = 200) => {
    const response = await app.inject({ method: 'GET', url });
    assert.equal(response.statusCode, status, url + ': ' + response.body.slice(0, 150));
    assert.ok(response.headers['x-request-id']);
    return response.json();
  };
  const prepare = async () => {
    await owner.query('BEGIN');
    try {
      await migrate(owner);
      await grantReader(owner);
      await grantWriter(owner);
      const count = await seedCatalog(owner);
      await owner.query('COMMIT');
      return count;
    } catch (error) {
      await owner.query('ROLLBACK');
      throw error;
    }
  };
  await t.test('readiness depends on the database, liveness does not', async () => {
    assert.equal((await get('/health/live')).status, 'ok');
    assert.equal((await get('/health/ready', 503)).code, 'CATALOG_UNAVAILABLE');
    assert.equal(await prepare(), 3);
    assert.equal((await get('/health/ready')).database, 'postgresql');
    assert.equal(await prepare(), 0);
  });

  await t.test('three public cards, all nine plan versions and the expanded response agree', async () => {
    const list = await get(base);
    assert.equal(list.total, 3);
    assert.equal(list.nextCursor, null);
    assert.deepEqual(list.items, fixture.map(d => d.creator));
    const expanded = await get(base + '?include=plans');
    assert.equal(expanded.items.flatMap((c: { plans: unknown[] }) => c.plans).length, 9);
    for (const [index, expected] of fixture.entries()) {
      const { creator, ...details } = expected;
      assert.deepEqual(expanded.items[index], { ...creator, ...details });
      assert.deepEqual(await get(base + '/' + creator.id), expected);
    }
  });
  await t.test('text, facet, sorting and cursors', async () => {
    assert.equal((await get(base + '?q=mIo')).items[0].name, '星野澪');
    assert.equal((await get(base + '?q=' + encodeURIComponent('凪'))).total, 1);
    assert.equal((await get(base + '?dimension=content&tag=' + encodeURIComponent('遊戲實況'))).total, 2);
    assert.equal((await get(base + '?q=no-such-artist')).total, 0);
    const newest = await get(base + '?sort=newest&limit=2');
    assert.equal(newest.items[0].slug, 'yuzu');
    assert.equal(newest.total, 3);
    const last = await get(base + '?sort=newest&limit=2&cursor=' + newest.nextCursor);
    assert.equal(last.items.length, 1);
    assert.equal(last.items[0].slug, 'mio');
    assert.equal(last.nextCursor, null);
    await get(base + '?sort=featured&cursor=' + newest.nextCursor, 400);
    for (const query of ['tag=abc', 'limit=0', 'limit=101', 'include=all', 'cursor=bad', 'sort=unknown']) {
      await get(base + '?' + query, 400);
    }
    await get(base + '/invalid', 400);
    await get(base + '/' + randomUUID(), 404);
  });

  await t.test('reader has access to published views only', async () => {
    const { rows: [role] } = await pool.query(`SELECT current_user AS name,
      has_table_privilege('catalog.creators', 'SELECT') AS raw,
      has_table_privilege('catalog.public_creators', 'UPDATE') AS edits,
      has_table_privilege('catalog.plan_versions', 'INSERT') AS inserts`);
    assert.deepEqual(role, { name: 'starsea_api', raw: false, edits: false, inserts: false });
    assert.equal((await app.inject({ method: 'POST', url: base, headers: {
      host: '127.0.0.1:5173', origin: 'http://127.0.0.1:5173', 'x-starsea-action': '1',
    } })).statusCode, 404);
  });

  await t.test('new version replaces the price without overwriting history or reseeding', async () => {
    const planId = mio.plans[0].planId;
    const updated = randomUUID();
    await owner.query(`INSERT INTO catalog.plan_versions
      (id, plan_id, revision, name, amount_twd, description, benefits)
      VALUES ($1, $2, 2, '新版', 188, '測試內容', ARRAY['測試權益'])`, [updated, planId]);
    await owner.query('UPDATE catalog.plans SET current_version_id=$1 WHERE id=$2', [updated, planId]);
    assert.equal(await prepare(), 0);
    const detail = await get(first);
    assert.equal(detail.plans[0].id, updated);
    assert.equal(detail.plans[0].amountTwd, 188);
    assert.equal((await get(base)).items[0].startingPriceTwd, 188);
    const old = await owner.query('SELECT amount_twd FROM catalog.plan_versions WHERE id=$1', [mio.plans[0].id]);
    assert.equal(old.rows[0].amount_twd, 150);
    await assert.rejects(owner.query('UPDATE catalog.plans SET current_version_id=$1 WHERE id=$2',
      [mio.plans[1].id, planId]), { code: '23503' });
    await assert.rejects(owner.query('UPDATE catalog.plan_versions SET amount_twd=0 WHERE id=$1',
      [updated]), { code: '23514' });
  });

  await t.test('login, role scope, atomic publishing, concurrent edits, audit, revocation and logout', async () => {
    await verifyAccess(app, owner, writer, mio.creator.id, fixture[1].creator.id);
  });

  await t.test('retired plans and unpublished creators are excluded', async () => {
    await owner.query('UPDATE catalog.plans SET retired_at=now() WHERE creator_id=$1', [mio.creator.id]);
    const artist = await get(first);
    assert.equal(artist.creator.startingPriceTwd, null);
    assert.deepEqual(artist.plans, []);
    await owner.query("UPDATE catalog.creators SET status='suspended' WHERE id=$1", [mio.creator.id]);
    await get(first, 404);
    assert.equal((await get(base)).total, 2);
    await owner.query("UPDATE catalog.creators SET status='draft'");
    assert.deepEqual(await get(base), { items: [], total: 0, nextCursor: null });
    assert.equal((await pool.query('SELECT * FROM catalog.public_plans')).rowCount, 0);
  });
});
