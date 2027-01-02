import { z } from 'zod';
import { appearanceSchema, boardSchema, initialAppearance } from './board.js';

const text = z.string().trim().min(1);
const labels = z.array(text);
const amount = z.int().min(1).max(99999);
export const creatorSchema = z.object({
  id: z.uuid(), slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  name: text, nameEn: text, title: text, tags: labels,
  content: labels, mood: labels, format: labels,
  joinedOn: z.iso.date(), memberCount: z.int().nonnegative(),
  portraitUrl: z.string().regex(/^\/(?:assets\/[a-zA-Z0-9_.-]+|v1\/creators\/[a-f0-9-]{36}\/avatar\/[a-f0-9-]{36})$/),
  portraitX: z.int().min(0).max(100).nullable(),
  theme: z.enum(['lilac', 'sage', 'peach']),
  startingPriceTwd: amount.nullable(),
});
export const planSchema = z.object({
  id: z.uuid(), planId: z.uuid(), name: text, amountTwd: amount,
  allowImages: z.boolean().default(true), allowVoice: z.boolean().default(true),
  currency: z.literal('TWD'), description: text, benefits: labels.min(1),
});
export const detailSchema = z.object({
  creator: creatorSchema, appearance:appearanceSchema.default(initialAppearance), intro: z.string(), board: boardSchema.default([{kind:'intro',wide:true}]), plans: z.array(planSchema), termsVersion: text,
});
export const pageSchema = z.object({
  items: z.array(creatorSchema), total: z.int().nonnegative(), nextCursor: text.nullable(),
});
export const expandedPageSchema = pageSchema.extend({
  items: z.array(creatorSchema.extend({
    intro: detailSchema.shape.intro, appearance:detailSchema.shape.appearance, board: detailSchema.shape.board, plans: detailSchema.shape.plans, termsVersion: detailSchema.shape.termsVersion,
  })),
});
export type CreatorDetail = z.infer<typeof detailSchema>;
export type CatalogPage = z.infer<typeof pageSchema>;
