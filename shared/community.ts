import { z } from 'zod';
import type { Attachment } from './media.js';

const text = (limit: number) => z.string().trim().min(1).max(limit).refine(s => !s.includes('\0'));
export const messageInput = z.strictObject({ clientId: z.uuid(), text: text(500) });
export const actionInput = z.strictObject({
  messageId:z.uuid(), action:z.enum(['hide','recall','save','unsave']),
});
export type MessageAction = z.infer<typeof actionInput>;
export type ChatAccess = { tier:string | null; level:number | null; images:boolean; voice:boolean };
export const mediaFields = messageInput.extend({ text: z.string().trim().max(500).refine(s => !s.includes('\0')).default('') });
export const checkInInput = z.strictObject({ campaignId: z.uuid() });
export const redeemInput = z.strictObject({ perkId: z.uuid() });
export const fulfillInput = z.strictObject({ redemptionId: z.uuid() });
export const moderationInput = z.strictObject({ enabled: z.boolean(), words: z.array(text(40)).max(100) });
const points = z.int().min(1).max(1000);
export const campaignInput = z.strictObject({
  title: text(50), checkIn: points, firstMessage: points,
  perks: z.array(z.strictObject({
    label: text(50), cost: z.int().min(1).max(100000), stock: z.int().min(1).max(10000),
  })).min(1).max(6),
}).refine(c => new Set(c.perks.map(p => p.label)).size === c.perks.length);

export type CampaignInput = z.infer<typeof campaignInput>;
export type Message = {
  id: string; name: string; text: string; broadcast: boolean; time: string;
  attachments: Attachment[];
  mine: boolean;
  recalled: boolean;
};
export type HistoryPage = { messages: Message[]; more: boolean };
export type Receipt = {
  id: string; label: string; time: string; amount: number; fulfilled: string | null; name: string;
};
export type Room = HistoryPage & {
  viewer: string;
  access: ChatAccess;
  historyRevision: number;
  savedIds: string[];
  historyFrom: string | null;
  campaign: {
    id: string; title: string; checkIn: number; firstMessage: number; startedAt: string;
    perks: {id: string; label: string; cost: number; left: number; stock: number; claimed: boolean}[];
  } | null;
  wallet: {
    balance: number; checkedIn: boolean; chatted: boolean;
    entries: { id: string; amount: number; label: string; time: string }[];
  } | null;
  stats: { participants: number; credits: number; claimed: number; messages: number; fans: number } | null;
  receipts: Receipt[];
};
