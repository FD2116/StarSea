import { z } from 'zod';
import { appearanceSchema, avatarData, boardSchema, publicName } from './board.js';
import { detailSchema } from './catalog.js';

export type Account = {
  id: string;
  username: string;
  displayName: string;
  role: 'fan' | 'creator' | 'admin';
  creatorId: string | null;
};

const line = (max: number) => z.string().trim().min(1).max(max).regex(/^[^\u0000-\u001f\u007f]+$/);
export const updateSchema = z.strictObject({
  revision: z.string().regex(/^[a-f0-9]{64}$/),
  name: publicName.optional(), nameEn: publicName.optional(),
  appearance:appearanceSchema.optional(), board: boardSchema.optional(), avatar: avatarData.nullable().optional(),
  title: line(80),
  intro: z.string().trim().min(1).max(800).refine(s => !s.includes('\0')),
  plans: z.array(z.strictObject({
    planId: z.uuid().optional(),
    allowImages: z.boolean().optional(), allowVoice: z.boolean().optional(),
    name: line(24),
    amountTwd: z.int().min(1).max(99999),
    description: line(100),
    benefits: z.array(line(500)).min(1).refine(values => values.join('\n').length <= 500),
  })).min(1).max(12),
}).refine(({ plans }) => {
  const ids = plans.flatMap(plan => plan.planId ? [plan.planId] : []);
  const names = plans.map(plan => plan.name.normalize('NFKC').toLowerCase().replace(/\s+/g, ''));
  return new Set(ids).size === ids.length && new Set(names).size === names.length;
});

export const workspaceSchema = z.object({
  defaultPortrait:z.object({portraitUrl:z.string(),portraitX:z.number().nullable()}),
  detail: detailSchema, revision: z.string(), changed: z.boolean().optional(),
});
export type Workspace = z.infer<typeof workspaceSchema>;
export type Update = z.infer<typeof updateSchema>;
export type Feature = {
  role: Account['role']; group: string; name: string; status: 'live' | 'demo' | 'pending';
  path: string; check: string; next: string;
};
export type Recommendation = {
  name:string; sources:string[]; why:string; fan:string; creator:string; admin:string; done:string;
};
export type Overview = {
  inventory: Feature[];
  priorities: Recommendation[];
  deferred: string[];
  accounts: { role: Account['role']; count: number }[];
  creators: { id: string; name: string; prices: number[] }[];
  community: {
    id: string; name: string; campaign: string | null; messages: number;
    participants: number; credits: number; claimed: number; pending: number;
  }[];
  publications: number;
  recent: { id: string; actor: string; creator: string; time: string; changes: string[] }[];
  releases: {
    title: string; date: string; branch: string; business: string; system: string; steps: string;
    commit?: string;
  }[];
};
