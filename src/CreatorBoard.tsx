import { ArrowUpRight, CheckCircle2, Heart, Link2, NotebookPen, Radio, Sparkles } from 'lucide-react';
import { blockSchema, type Block } from '../shared/board';
import { portraitStyle, type Creator } from './discoveryData';
import './creator-board.css';

export const modules = {
  intro:{label:'自我介紹', Icon:Sparkles}, stream:{label:'近期直播', Icon:Radio},
  preferences:{label:'興趣與偏好', Icon:Heart}, note:{label:'自由筆記', Icon:NotebookPen},
  link:{label:'外部連結', Icon:Link2},
};

export function ArtistHero({ artist }: {artist:Creator}) {
  return <section className={'profile-hero '+artist.color} aria-label={artist.name+'的角色肖像'}>
    <div className="profile-hero-copy">
      <span className="pill">STARSEA CREATOR <CheckCircle2 size={12}/></span>
      <h1>{artist.name}<span>{artist.en}</span></h1><p>{artist.title}</p>
      <div className="tag-row">{artist.tags.map(t => <span key={t}>{t}</span>)}</div>
      <span className="profile-star">✧</span>
    </div>
    <div className={'portrait '+artist.color+' profile-portrait'} role="img" aria-label={artist.name+'的頭像'} style={portraitStyle(artist)}/>
  </section>;
}

export function BoardContent({ item, intro, edit=false }: {item:Block;intro:string;edit?:boolean}) {
  const {label,Icon} = modules[item.kind];
  const url = 'url' in item && blockSchema.safeParse(item).success ? item.url : '';
  const chips = item.kind==='preferences' ? item.text.split(/[、,，\n]/).map(s=>s.trim()).filter(Boolean) : [];
  return <div className={'board-content board-'+item.kind+(item.kind==='intro'?' about-creator':'')}>
    <header><Icon size={16}/>{label}</header>
    <h3>{item.kind==='intro'?'關於我的小小宇宙':item.title || label}</h3>
    {item.kind==='intro' && <p>{intro}</p>}
    {item.kind==='stream' && item.when && <p>{item.when}</p>}
    {item.kind==='note' && <p>{item.text || (edit?'寫幾句想給粉絲的話…':'')}</p>}
    {item.kind==='preferences' && <div className="board-chips">
      {chips.map((chip,i) => <span key={i}>{chip}</span>)}{edit && !chips.length && '用頓號分開每個標籤'}
    </div>}
    {'url' in item && (edit || !url ? <small>{url ? new URL(url).hostname : '請填寫標題與 HTTPS 網址'}</small> :
      <a href={url} target="_blank" rel="noopener noreferrer">{item.kind==='stream'?'觀看直播或回放':'前往連結'} · {new URL(url).hostname}<ArrowUpRight size={15}/></a>)}
  </div>;
}

export function CreatorBoard({ board, intro }:{board:Block[];intro:string}) {
  if (!board.length) return null;
  return <section className="creator-board" aria-label="藝人拼貼板">
    {board.map((item,i) => <article className={item.wide?'board-wide':''} key={i}>
      <BoardContent item={item} intro={intro}/>
    </article>)}
  </section>;
}
