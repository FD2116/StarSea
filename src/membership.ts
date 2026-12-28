export type CreatorId = 'mio' | 'nagi' | 'yuzu';
export type MembershipTier = { id: string; name: string; price: number; description: string; benefits: string[] };
export type TierCatalog = Record<CreatorId, MembershipTier[]>;
export type ModerationRules = { enabled: boolean; words: string[] };
const baseBenefits = ['會員日常聊天室', '文字、圖片與語音分享', '留下只給創作者看的留言'];
const tier = (id: string, name: string, price: number, description: string, extra: string): MembershipTier => ({ id, name, price, description, benefits: [...baseBenefits, extra] });
export const initialTiers: TierCatalog = {
  mio: [tier('mio-1', '微光旅人', 150, '從一點微光開始，收藏澪的小日常。', '每月一張會員桌布'), tier('mio-2', '星月同伴', 300, '多靠近一點，聽見月光下的悄悄話。', '微光旅人內容＋每週晚安語音'), tier('mio-3', '銀河守望者', 450, '把溫柔留成一片銀河，陪伴每個重要時刻。', '星月同伴內容＋每月限定歌聲片段')],
  nagi: [tier('nagi-1', '森林散步者', 120, '在森林裡找到一處屬於自己的休息站。', '每月森林生活照片集'), tier('nagi-2', '樹屋常客', 280, '一起坐進樹屋，交換遊戲與生活的小發現。', '森林散步者內容＋遊戲手記'), tier('nagi-3', '森之守護者', 520, '把慢步調的陪伴，留給每一段平凡日子。', '樹屋常客內容＋每月限定療癒語音')],
  yuzu: [tier('yuzu-1', '小柚子', 180, '每天補充一點快樂，從一顆小柚子開始。', '每月元氣手機桌布'), tier('yuzu-2', '陽光補給隊', 360, '加入陽光補給隊，一起收集冒險碎片。', '小柚子內容＋每週幕後小故事'), tier('yuzu-3', '滿滿維他命', 680, '把快樂裝滿口袋，分享更多珍藏的瞬間。', '陽光補給隊內容＋每月元氣語音包')],
};
export const initialRules: Record<CreatorId, ModerationRules> = {
  mio: { enabled: true, words: ['髒話示範', '爭議話題示範'] },
  nagi: { enabled: true, words: ['髒話示範'] },
  yuzu: { enabled: true, words: ['髒話示範'] },
};
export const normalizeTerm = (text: string) => text.normalize('NFKC').toLocaleLowerCase().replace(/\s+/g, '');
export function containsBlockedTerm(text: string, rules: ModerationRules) {
  const content = normalizeTerm(text);
  return rules.enabled && rules.words.some(word => content.includes(normalizeTerm(word)));
}
export const money = (price: number) => price.toLocaleString('zh-TW');
