import { useState, type CSSProperties } from 'react';
import { ArrowDownRight, ArrowUpRight, ChevronRight, Info, Minus, TrendingUp } from 'lucide-react';

type CreatorId = 'mio' | 'nagi' | 'yuzu';
type RankingCreator = { id: CreatorId; name: string; en: string; title: string; tags: string[]; index: number; color: string; members: number };
type Props = { creators: RankingCreator[]; onOpen: (id: CreatorId) => void; onDiscover?: () => void };
type Signal = { interaction: number; growth: number; previousRank: number; note: string };
const samples: Record<'week' | 'month', Record<CreatorId, Signal>> = {
  week: {
    mio: { interaction: 93, growth: 85, previousRank: 1, note: '晚安語音與日常歌聲，讓陪伴慢慢累積。' },
    nagi: { interaction: 85, growth: 82, previousRank: 3, note: '從遊戲手記到森林散步，留住願意慢下來的人。' },
    yuzu: { interaction: 95, growth: 93, previousRank: 2, note: '遊戲碎片和元氣日常，最近多了不少新同伴。' },
  },
  month: {
    mio: { interaction: 95, growth: 92, previousRank: 2, note: '一個月的歌聲與睡前語音，成了大家期待的小習慣。' },
    nagi: { interaction: 88, growth: 86, previousRank: 3, note: '安靜但持續的日常分享，累積了更多森林同伴。' },
    yuzu: { interaction: 85, growth: 86, previousRank: 1, note: '把冒險和快樂帶進生活，和大家一起收藏小確幸。' },
  },
};

function Movement({ difference }: { difference: number }) {
  if (!difference) return <span className="ranking-movement steady"><Minus size={15} />持平</span>;
  return <span className={`ranking-movement ${difference > 0 ? 'up' : 'down'}`}>{difference > 0 ? <ArrowUpRight size={16} /> : <ArrowDownRight size={16} />}{difference > 0 ? '上升' : '下降'} {Math.abs(difference)}</span>;
}

export default function Rankings({ creators, onOpen, onDiscover }: Props) {
  const [period, setPeriod] = useState<'week' | 'month'>('week');
  const entries = creators.map(creator => {
    const signal = samples[period][creator.id];
    return { creator, signal, score: Math.round((signal.interaction * .6 + signal.growth * .4) * 10) / 10 };
  }).sort((left, right) => right.score - left.score || left.creator.index - right.creator.index);

  return <div className="rankings-page">
    <header className="rankings-heading"><div><span className="rankings-intro-icon"><TrendingUp size={22} /></span><h1>近期熱度</h1><p>最近，被更多人聽見的藝人。<br className="ranking-mobile-break" />找到下一位想一起度過日常的人。</p></div><div className="ranking-period" role="group" aria-label="排行榜時間範圍"><button className={period === 'week' ? 'active' : ''} aria-pressed={period === 'week'} onClick={() => setPeriod('week')}>近 7 天</button><button className={period === 'month' ? 'active' : ''} aria-pressed={period === 'month'} onClick={() => setPeriod('month')}>近 30 天</button></div></header>
    <div className="rankings-meta"><p><span className="ranking-sample-dot" />示範榜單<span>依近期互動與成長排序</span></p><span>{creators.length} 位藝人</span></div>
    <section className="ranking-board" aria-label={`${period === 'week' ? '近7天' : '近30天'}藝人熱度榜`}>
      <div className="ranking-column-labels" aria-hidden="true"><span>名次</span><span>藝人</span><span>熱度指數</span></div>
      <ol className="ranking-list" key={period}>{entries.map(({ creator, signal, score }, index) => <li key={creator.id} className={`ranking-entry ${index === 0 ? 'ranking-leader' : ''}`} data-creator={creator.id}>
        <span className="ranking-place" aria-label={`第${index + 1}名`}>{String(index + 1).padStart(2, '0')}{index === 0 && <span>本期第一</span>}</span>
        <button className="ranking-artist" onClick={() => onOpen(creator.id)} aria-label={`認識${creator.name} ${creator.en}`}><span className={`portrait ranking-portrait ${creator.color}`} style={{ '--portrait-x': `${creator.index * 50}%` } as CSSProperties} role="img" aria-label={`${creator.name}的虛構角色插畫`} /><span className="ranking-identity"><span className="ranking-artist-name">{creator.name}<small>{creator.en}</small><ChevronRight size={19} /></span><span className="ranking-artist-title">{index === 0 ? signal.note : creator.title}</span><span className="ranking-tags">{creator.tags.map(tag => <span key={tag}>{tag}</span>)}</span>{index === 0 && <span className="ranking-profile-link">認識這位藝人<ChevronRight size={16} /></span>}</span></button>
        <div className="ranking-score"><strong>{score.toFixed(1)}</strong><Movement difference={signal.previousRank - index - 1} /><span className="ranking-score-caption">熱度指數 / 100</span></div>
      </li>)}</ol>
    </section>
    <div className="rankings-footnote"><details className="ranking-method"><summary><Info size={15} />熱度怎麼計算？</summary><p>這份榜單使用虛構示範資料，以「有效互動」60% 與「近期成長」40% 的標準化分數加權，切換時間會改用該區間的分數重新排序。升降與前一個同長度區間比較。</p><p>會員總數與付費金額不直接計入熱度；目前並非真實或即時排行。</p></details>{onDiscover && <button className="ranking-discover-link" onClick={onDiscover}>按照喜歡的氛圍找藝人<ChevronRight size={17} /></button>}</div>
  </div>;
}
