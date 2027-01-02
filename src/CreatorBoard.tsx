import { ArrowUpRight, CalendarClock, CircleHelp, Heart, Palette, Sparkle, Link2, NotebookPen, Radio, Sparkles } from 'lucide-react';
import { Answer, Countdown, StarMap, Stars, SupportColor, widthClass } from './Starlight';
import { blockSchema, type Block } from '../shared/board';
import { portraitStyle, type Creator } from './discoveryData';
import './creator-board.css';

export const modules = {
  intro:{label:'自我介紹', Icon:Sparkles}, stream:{label:'近期直播', Icon:Radio},
  preferences:{label:'興趣與偏好', Icon:Heart}, note:{label:'自由筆記', Icon:NotebookPen},
  link:{label:'外部連結', Icon:Link2},
  countdown:{label:'活動倒數', Icon:CalendarClock}, question:{label:'星光問答', Icon:CircleHelp},
  color:{label:'應援色', Icon:Palette},
};

export function ArtistHero({ artist }: {artist:Creator}) {
  return <section className={'profile-hero '+artist.color} aria-label={artist.name+'的角色肖像'}>
    <Stars/><StarMap/>
    <div className="profile-hero-copy">
      <span className="sky-kicker"><Sparkle size={15} fill="currentColor"/> STARSEA CREATOR</span>
      <h1 className={Array.from(artist.name).length>6?'long-artist-name':undefined}>{artist.name}<span>{artist.en}</span></h1><p>{artist.title}</p>
      <div className="tag-row">{artist.tags.map(t => <span key={t}>{t}</span>)}</div>
    </div>
    <div className="sky-photo-shell">
      <div className="photo-orbit" aria-hidden="true"/>
      <div className={'portrait '+artist.color+' profile-portrait'} role="img" aria-label={artist.name+'的頭像'} style={portraitStyle(artist)}/>
    </div>
  </section>;
}

export function BoardContent({ item, intro, edit=false }: {item:Block;intro:string;edit?:boolean}) {
  const {label,Icon} = modules[item.kind];
  const url = 'url' in item && blockSchema.safeParse(item).success ? item.url : '';
  const chips = item.kind==='preferences' ? item.text.split(/[、,，\n]/).map(s=>s.trim()).filter(Boolean) : [];
  return <div className={'board-content board-'+item.kind+(item.kind==='intro'?' about-creator':'')}>
    {item.kind==='intro' && <StarMap/>}
    <header><Icon size={16}/>{label}</header>
    <h3>{item.kind==='intro'?'關於我的小小宇宙':item.title || label}</h3>
    {item.kind==='intro' && <p>{intro}</p>}
    {item.kind==='stream' && item.when && <p>{item.when}</p>}
    {item.kind==='countdown' && <Countdown at={item.at}/>}
    {item.kind==='question' && <Answer answer={item.answer} edit={edit}/>}
    {item.kind==='color' && <SupportColor hex={item.hex} edit={edit}/>}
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
    {board.map((item,i) => <article className={widthClass(item)} key={i}>
      <BoardContent item={item} intro={intro}/>
    </article>)}
  </section>;
}
