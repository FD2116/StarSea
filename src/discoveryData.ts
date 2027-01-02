import type { CSSProperties } from 'react';
import type { CreatorDetail } from '../shared/catalog';
import type { ModerationRules, TierCatalog } from './membership';

export type Creator = CreatorDetail['creator'] & {
  en: string;
  color: string;
  members: number;
  intro: string;
  appearance: CreatorDetail['appearance'];
  board: CreatorDetail['board'];
  index: number;
};

export function portraitStyle(creator: Creator): CSSProperties {
  return {
    '--portrait-x': (creator.portraitX ?? 50) + '%',
    ...(creator.portraitX === null && { backgroundSize: 'cover' }),
    ...(import.meta.env.MODE !== 'demo' && { backgroundImage: 'url(' + creator.portraitUrl + ')' }),
  } as CSSProperties;
}

// Translate the API representation once. UI state is keyed by stable UUIDs, artwork by slug.
export function toCatalog(details: CreatorDetail[]) {
  const creators: Creator[] = [];
  const initialTiers: TierCatalog = {};
  const initialRules: Record<string, ModerationRules> = {};
  for (const [index, { creator, intro, appearance, board, plans }] of details.entries()) {
    creators.push({ ...creator, index, intro, appearance, board, en: creator.nameEn, color: creator.theme, members: creator.memberCount });
    initialTiers[creator.id] = plans.map(plan => ({
      id: plan.planId, versionId: plan.id, name: plan.name, price: plan.amountTwd,
      allowImages: plan.allowImages, allowVoice: plan.allowVoice,
      description: plan.description, benefits: plan.benefits,
    }));
    initialRules[creator.id] = {
      enabled: true,
      words: creator.slug === 'mio' ? ['髒話示範', '爭議話題示範'] : ['髒話示範'],
    };
  }
  return { creators, initialTiers, initialRules };
}
export type Catalog = ReturnType<typeof toCatalog>;
