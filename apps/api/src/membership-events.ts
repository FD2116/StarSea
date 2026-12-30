import type { Pool } from 'pg';
import { z } from 'zod';
import { transact } from './community-store.js';

// Trusted integration boundary only. No HTTP route or browser may assert a subscription.
// The future adapter must verify the provider, map identities and deduplicate the billing period.
const eventSchema = z.strictObject({
  source: z.enum(['youtube', 'starsea']),
  eventId: z.string().trim().min(1).max(180),
  fanId: z.uuid(), creatorId: z.uuid(),
});

export function recordVerifiedMembership(pool: Pool, input: z.infer<typeof eventSchema>) {
  const event = eventSchema.parse(input);
  return transact(pool,event.creatorId, async db => {
    const args = [event.source,event.eventId,event.creatorId,event.fanId];
    const inserted = await db.query(`INSERT INTO community.membership_events(source,event_id,creator_id,fan_id)
      SELECT $1,$2,$3,id FROM identity.accounts WHERE id=$4 AND role='fan' AND enabled
      ON CONFLICT DO NOTHING`,args);
    // YouTube subscriptions, views and engagement never grant points, perks or room access.
    if (!inserted.rowCount || event.source !== 'starsea') return 0;
    const credits = 30;
    await db.query(`INSERT INTO community.ledger (creator_id,fan_id,event_key,reason,amount,label)
      VALUES ($1,$2,$3,'starsea',$4,'星海會員當期回饋')`,
    [event.creatorId,event.fanId,'membership:'+event.eventId,credits]);
    return credits;
  });
}
