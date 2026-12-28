import type { CreatorId } from './membership';

/** Multiple labels per dimension allow an artist to grow beyond one content category. */
export const artistDiscovery: Record<CreatorId, { content: string[]; mood: string[]; format: string[]; joinedOn: string }> = {
  mio: { content: ['歌唱音樂', '生活雜談'], mood: ['溫柔療癒'], format: ['語音日常', '文字聊天'], joinedOn: '2026-10-08' },
  nagi: { content: ['遊戲實況', '生活雜談'], mood: ['慢步調', '溫柔療癒'], format: ['照片手記', '文字聊天'], joinedOn: '2026-10-26' },
  yuzu: { content: ['遊戲實況', '生活雜談'], mood: ['元氣陪伴'], format: ['語音日常', '照片手記'], joinedOn: '2026-11-12' },
};
