import { z } from 'zod';

export const boardLimit = 10;
const line = (max:number) => z.string().trim().min(1).max(max).regex(/^[^\u0000-\u001f\u007f]+$/);
const prose = z.string().trim().min(1).max(500).refine(value => !value.includes('\0'));
const link = z.string().trim().max(600).refine(value => {
  if (!/^https:\/\/[^\s\\]+$/i.test(value)) return false;
  try {
    const url = new URL(value);
    return !!url.hostname && !url.username && !url.password;
  } catch { return false; }
});
export const appearanceSchema = z.strictObject({
  palette:z.enum(['auto','lilac','sage','peach','blue']),
  frame:z.enum(['orbit','cover']),
  glass:z.enum(['frost','clear']),
});
export type Appearance = z.infer<typeof appearanceSchema>;
export const initialAppearance:Appearance = {palette:'auto',frame:'orbit',glass:'frost'};
const taipeiMinute = z.string().regex(/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d$/)
  .refine(value => z.iso.date().safeParse(value.slice(0,10)).success);
const common = { wide:z.boolean(), span:z.enum(['third','two-thirds']).optional() };
const titled = { ...common, title:line(48) };
export const blockSchema = z.discriminatedUnion('kind',[
  z.strictObject({ ...common, kind:z.literal('intro') }),
  z.strictObject({ ...titled, kind:z.literal('stream'), url:link, when:line(60).or(z.literal('')) }),
  z.strictObject({ ...titled, kind:z.literal('preferences'), text:prose }),
  z.strictObject({ ...titled, kind:z.literal('note'), text:prose }),
  z.strictObject({ ...titled, kind:z.literal('link'), url:link }),
  z.strictObject({ ...titled, kind:z.literal('countdown'), at:taipeiMinute }),
  z.strictObject({ ...titled, kind:z.literal('question'), answer:prose }),
  z.strictObject({ ...titled, kind:z.literal('color'), hex:z.string().regex(/^#[a-f\d]{6}$/i).toLowerCase() }),
]);
export const boardSchema = z.array(blockSchema).max(boardLimit)
  .refine(items => items.every(item => !item.wide || !item.span))
  .refine(items => items.filter(item => item.kind==='intro').length<=1);
export const publicName = line(32);
export const avatarData = z.string().max(1_400_000).regex(/^data:image\/(webp|png|jpeg);base64,[a-zA-Z0-9+/]+={0,2}$/);
export type Block = z.infer<typeof blockSchema>;
