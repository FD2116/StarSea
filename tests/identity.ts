import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { Client, Pool } from 'pg';
import { seedAccounts } from '../db/identity.js';
import { verifyBoard } from './board.js';
import { verifyCommunity } from './community.js';
import type { Overview, Update, Workspace } from '../shared/workspace.js';

export async function verifyAccess(app: FastifyInstance, owner: Client, writer: Pool, artist: string, other: string) {
  const passwords = Object.fromEntries(['fan', 'fan2', 'admin', 'mio', 'nagi', 'yuzu'].map(name => [name, randomUUID()]));
  await seedAccounts(owner, passwords);
  await seedAccounts(owner, passwords);
  const profile = '/v1/studio/' + artist;
  const admin = '/v1/admin/overview';
  const headers = { host: '127.0.0.1:5173', origin: 'http://127.0.0.1:5173', 'x-starsea-action': '1' };
  async function call(method: 'GET' | 'POST' | 'PUT', url: string, status: number, cookie = '', payload?: object) {
    const result = await app.inject({ method, url, headers: { ...headers, cookie }, payload });
    assert.equal(result.statusCode, status, method + ' ' + url + ' ' + result.json().title);
    return result;
  }
  async function signIn(username: string) {
    const result = await call('POST', '/v1/auth/login', 200, '', { username, password: passwords[username] });
    assert.equal(result.json().user.username, username);
    assert.ok(!result.body.includes('password'));
    const set = String(result.headers['set-cookie']);
    assert.ok(set.includes('HttpOnly') && set.includes('SameSite=Strict'));
    return set.split(';')[0];
  }
  assert.equal((await call('GET', '/v1/me', 200)).json().user, null);
  assert.equal((await app.inject({ method: 'POST', url: '/v1/auth/login' })).statusCode, 403);
  assert.equal((await app.inject({ method: 'POST', url: '/v1/auth/login',
    headers: { ...headers, origin: 'http://localhost:4173' } })).statusCode, 403);
  await call('GET', admin, 401);
  await call('PUT', profile, 401, '', {});
  await call('POST', '/v1/auth/login', 401, '', { username: 'fan', password: 'invalid' });
  const visitor = await signIn('fan');
  await call('GET', admin, 403, visitor);
  await call('GET', profile, 403, visitor);
  const staff = await signIn('admin');
  await call('PUT', profile, 403, staff, {});
  const creator = await signIn('mio');
  await call('GET', admin, 403, creator);
  await call('PUT', '/v1/studio/' + other, 403, creator, {});
  const current: Workspace = (await call('GET', profile, 200, creator)).json();
  const { title } = current.detail.creator;
  const plans = current.detail.plans.map(({ id: _, currency: __, ...plan }) => plan);
  const input: Update = { title, intro: current.detail.intro, plans, revision: current.revision };
  const save = (body: Update, status = 200) => call('PUT', profile, status, creator, body);
  assert.equal((await save(input)).json().changed, false);
  await save({ ...input, plans: [] }, 400);
  await save({ ...input, plans: [plans[0], plans[0]] }, 400);
  await save({ ...input, plans: [{ ...plans[0], amountTwd: -1 }] }, 400);
  await save({ ...input, plans: [{ ...plans[0], planId: randomUUID() }] }, 400);
  const updated = { ...input, title: '第二階段', intro: '新簡介', plans: [
    { ...plans[1], amountTwd: 399 }, plans[0], { ...plans[2], name: '新方案', planId: undefined },
  ] };
  const results = await Promise.all([1, 2].map(() => app.inject({
    url: profile, method: 'PUT', headers: { ...headers, cookie: creator }, payload: updated,
  })));
  assert.deepEqual(results.map(r => r.statusCode).sort(), [200, 409]);
  const saved: Workspace = results.find(r => r.statusCode === 200)!.json();
  assert.equal(saved.detail.plans[0].amountTwd, 399);
  assert.equal(saved.detail.plans[1].id, current.detail.plans[0].id);
  assert.notEqual(saved.detail.plans[2].planId, plans[2].planId);
  assert.equal(saved.detail.intro, updated.intro);
  assert.equal(saved.detail.creator.title, updated.title);
  assert.deepEqual((await call('GET', '/v1/creators/' + artist, 200)).json(), saved.detail);
  const overview: Overview = (await call('GET', admin, 200, staff)).json();
  assert.equal(overview.publications, 1);
  assert.equal(overview.recent[0].actor, 'mio');
  assert.equal(overview.accounts.reduce((n, role) => n + role.count, 0), 6);
  assert.ok(overview.releases[0].business && overview.releases[0].system);
  const active = overview.priorities.flatMap(p => p.sources);
  assert.deepEqual(new Set([...active,...overview.deferred]),
    new Set(overview.inventory.filter(f => f.status !== 'live').map(f => f.name)));
  assert.ok(overview.deferred.every(name => !active.includes(name)));
  for (const plan of overview.priorities) {
    assert.ok(plan.sources.length && [plan.name,plan.why,plan.fan,plan.creator,plan.admin,plan.done].every(s => s.trim()));
  }
  const permissions = await writer.query(`SELECT has_table_privilege('identity.accounts','UPDATE') AS roles,
    has_table_privilege('catalog.plan_versions','DELETE') AS history,
    has_table_privilege('catalog.publication_log','UPDATE') AS audit`);
  assert.deepEqual(permissions.rows[0], { roles: false, history: false, audit: false });
  await verifyBoard(app,artist,other,creator,visitor,staff);
  await verifyCommunity(app, owner, writer, artist, other, {
    fan: visitor, admin: staff, mio: creator, fan2: await signIn('fan2'), nagi: await signIn('nagi'),
  });
  await owner.query("UPDATE identity.accounts SET enabled=false WHERE username='mio'");
  await call('GET', profile, 401, creator);
  await owner.query("UPDATE identity.sessions SET expires_at=now() WHERE account_id IN (SELECT id FROM identity.accounts WHERE role='admin')");
  await call('GET', admin, 401, staff);
  await call('POST', '/v1/auth/logout', 200, visitor, {});
  assert.equal((await call('GET', '/v1/me', 200, visitor)).json().user, null);
}
