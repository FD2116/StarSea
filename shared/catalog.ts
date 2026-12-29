import { z } from 'zod';

const text = z.string().trim().min(1);
const labels = z.array(text);
const amount = z.int().min(1).max(99999);
export const creatorSchema = z.object({
  id: z.uuid(), slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  name: text, nameEn: text, title: text, tags: labels,
  content: labels, mood: labels, format: labels,
  joinedOn: z.iso.date(), memberCount: z.int().nonnegative(),
  portraitUrl: z.string().regex(/^\/assets\/[a-zA-Z0-9_.-]+$/),
  portraitX: z.int().min(0).max(100).nullable(),
  theme: z.enum(['lilac', 'sage', 'peach']),
  startingPriceTwd: amount.nullable(),
});
export const planSchema = z.object({
  id: z.uuid(), planId: z.uuid(), name: text, amountTwd: amount,
  currency: z.literal('TWD'), description: text, benefits: labels.min(1),
});
export const detailSchema = z.object({
  creator: creatorSchema, intro: text, plans: z.array(planSchema), termsVersion: text,
});
export const pageSchema = z.object({
  items: z.array(creatorSchema), total: z.int().nonnegative(), nextCursor: text.nullable(),
});
export const expandedPageSchema = pageSchema.extend({
  items: z.array(creatorSchema.extend({
    intro: detailSchema.shape.intro, plans: detailSchema.shape.plans, termsVersion: detailSchema.shape.termsVersion,
  })),
});
export type CreatorDetail = z.infer<typeof detailSchema>;
export type CatalogPage = z.infer<typeof pageSchema>;
