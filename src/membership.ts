export type CreatorId = string;
export type MembershipTier = {
  id:string; versionId?:string; name:string; price:number; description:string; benefits:string[];
  allowImages?:boolean; allowVoice?:boolean;
};
export type TierCatalog = Record<CreatorId, MembershipTier[]>;
export type ModerationRules = { enabled: boolean; words: string[] };
export function startingPrice(tiers: MembershipTier[]) {
  return tiers.length ? Math.min(...tiers.map(t => t.price)) : null;
}
export function priceLabel(tiers: MembershipTier[]) {
  const amount = startingPrice(tiers);
  return amount === null ? '暫停新訂閱' : 'NT$' + money(amount) + ' 起 / 月';
}
export const normalizeTerm = (text: string) => text.normalize('NFKC').toLocaleLowerCase().replace(/\s+/g, '');
export function containsBlockedTerm(text: string, rules: ModerationRules) {
  const content = normalizeTerm(text);
  return rules.enabled && rules.words.some(word => content.includes(normalizeTerm(word)));
}
export const money = (price: number) => price.toLocaleString('zh-TW');
