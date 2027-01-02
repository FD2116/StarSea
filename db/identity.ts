import { randomBytes } from 'node:crypto';
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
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
    GRANT SELECT (id, status, intro, portrait_url, portrait_x), UPDATE (title, intro, name, name_en, board, appearance, avatar, avatar_id) ON catalog.creators TO starsea_writer;
    GRANT SELECT, INSERT, UPDATE (current_version_id, retired_at, display_order) ON catalog.plans TO starsea_writer;
    GRANT SELECT, INSERT ON catalog.plan_versions, catalog.publication_log TO starsea_writer;
    GRANT USAGE ON SCHEMA community TO starsea_writer;
    GRANT SELECT ON community.passes TO starsea_writer;
    GRANT SELECT, INSERT, UPDATE (hidden, saved) ON community.message_preferences TO starsea_writer;
    GRANT UPDATE (body, media_fingerprint, recalled_at) ON community.messages TO starsea_writer;
    GRANT DELETE ON community.attachments TO starsea_writer;
    GRANT SELECT, INSERT ON community.messages, community.attachments, community.campaigns, community.perks,
      community.ledger, community.fulfillments, community.membership_events, community.moderation TO starsea_writer;
    GRANT UPDATE (closed_at) ON community.campaigns TO starsea_writer;
    GRANT UPDATE (enabled, terms) ON community.moderation TO starsea_writer`);
}

const accounts = [
  ['admin', '平台管理員', 'admin'], ['fan', '小星星', 'fan'], ['fan2', '海鹽奶蓋', 'fan'],
  ['mio', '星野澪', 'creator'], ['nagi', '森野凪', 'creator'], ['yuzu', '日向柚', 'creator'],
];

export function localPasswords() {
  const file = '.starsea/accounts.txt';
  if (!existsSync(file)) {
    const lines = accounts.map(([name]) => name + '\t' + randomBytes(15).toString('base64url'));
    writeFileSync(file, lines.join('\n') + '\n', { mode: 0o600, flag: 'wx' });
  }
  const content = readFileSync(file, 'utf8');
  const passwords = Object.fromEntries(content.trim().split(/\r?\n/).map(line => line.split('\t')));
  if (!passwords.fan2) {
    passwords.fan2 = randomBytes(15).toString('base64url');
    appendFileSync(file, (content.endsWith('\n') ? '' : '\n') + 'fan2\t' + passwords.fan2 + '\n');
  }
  return passwords;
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
  await client.query(`INSERT INTO community.passes (creator_id,fan_id,plan_id)
    SELECT c.id,a.id,(SELECT plan_id FROM catalog.public_plans v WHERE v.creator_id=c.id
      ORDER BY CASE WHEN a.username='fan2' THEN -v.display_order ELSE v.display_order END LIMIT 1)
    FROM catalog.creators c CROSS JOIN identity.accounts a
    WHERE c.slug IN ('mio','nagi','yuzu') AND a.role='fan' AND a.username IN ('fan','fan2')
    ON CONFLICT DO NOTHING`);
  await client.query(`INSERT INTO community.moderation (creator_id,terms)
    SELECT id, CASE WHEN slug='mio' THEN ARRAY['髒話示範','爭議話題示範'] ELSE ARRAY['髒話示範'] END
    FROM catalog.creators ON CONFLICT DO NOTHING`);
  // Never reopen a campaign the artist has ended, even when setup runs again.
  await client.query(`WITH added AS (
    INSERT INTO community.campaigns (creator_id,title,check_in,first_message)
    SELECT c.id, CASE c.slug WHEN 'mio' THEN '澪的晚安點歌會' WHEN 'nagi' THEN '凪的遊戲同樂夜'
      ELSE '柚的午後茶會' END, 10, 20
    FROM catalog.creators c WHERE c.slug IN ('mio','nagi','yuzu')
      AND NOT EXISTS (SELECT 1 FROM community.campaigns x WHERE x.creator_id=c.id)
    RETURNING id
  ) INSERT INTO community.perks (campaign_id,label,cost,stock)
    SELECT id,label,cost,stock FROM added CROSS JOIN
    (VALUES ('親簽拍立得',30,10),('限定活動入場券',20,30)) AS gifts(label,cost,stock)`);
}
