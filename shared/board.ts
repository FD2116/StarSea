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
const common = { wide:z.boolean() };
const titled = { ...common, title:line(48) };
export const blockSchema = z.discriminatedUnion('kind',[
  z.strictObject({ ...common, kind:z.literal('intro') }),
  z.strictObject({ ...titled, kind:z.literal('stream'), url:link, when:line(60).or(z.literal('')) }),
  z.strictObject({ ...titled, kind:z.literal('preferences'), text:prose }),
  z.strictObject({ ...titled, kind:z.literal('note'), text:prose }),
  z.strictObject({ ...titled, kind:z.literal('link'), url:link }),
]);
export const boardSchema = z.array(blockSchema).max(boardLimit)
  .refine(items => items.filter(item => item.kind==='intro').length<=1);
export const publicName = line(32);
export const avatarData = z.string().max(1_400_000).regex(/^data:image\/(webp|png|jpeg);base64,[a-zA-Z0-9+/]+={0,2}$/);
export type Block = z.infer<typeof blockSchema>;
