import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowUpRight, Bookmark, Check, Gift, MessageCircle, Radio, Search, ShieldCheck, Sparkles } from 'lucide-react';
import { portraitStyle, type Creator } from './discoveryData';
import type { Account } from '../shared/workspace';
import type { HistoryPage, Message, Room } from '../shared/community';
import Activities from './Activities';
import { ChatComposer, ChatMedia } from './ChatMedia';
import MessageMenu from './MessageMenu';
import { useRoom, dateLabel, type RoomClient } from './useRoom';
import './live-room.css';

export type LiveTab = 'chat' | 'rewards' | 'publish';
type Props = {
  user: Account; creator: Creator; artists?: Creator[]; tab: LiveTab;
  onTab: (tab: LiveTab) => void; choose?: (id: string) => void;
  profile: () => void; settings?: () => void; notice: (text: string) => void;
};

function Conversation({ client, room, user, creator, notice, settings, tab, sent }: {
  client: RoomClient; room: Room; user: Account; creator: Creator; notice: Props['notice'];
  settings: Props['settings']; tab: LiveTab; sent: () => void;
}) {
  const publish = tab === 'publish';
  const owner = !!room.stats;
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState(false);
  const [search, setSearch] = useState('');
  const [pages, setExtra] = useState<(HistoryPage & {revision:number})>();
  const extra = pages?.revision === room.historyRevision ? pages : undefined;
  const [favorites, setFavorites] = useState(false);
  const feed = useRef<HTMLDivElement>(null);
  const bottom = useRef(true);
  const previousHeight = useRef(0);
  const messages = [...(extra?.messages ?? []),...room.messages];
  const saved = new Set(room.savedIds);
  const visible = messages.filter(m => (!favorites || saved.has(m.id)) && !(filter && m.broadcast) &&
    (m.name+m.text).toLowerCase().includes(search.trim().toLowerCase()));
  const latest = room.messages.at(-1)?.id;
  const previous = useRef<Message[]>(room.messages);
  useEffect(() => {
    const old = previous.current;
    previous.current = room.messages;
    if (old.length && room.messages.length && old[0].id !== room.messages[0].id) {
      const cut = old.findIndex(m => m.id === room.messages[0].id);
      setExtra(items => cut > 0 && items ? { ...items, messages:[...items.messages,...old.slice(0,cut)] } : undefined);
    }
  },[room.messages]);
  useLayoutEffect(() => {
    if (!feed.current || tab !== 'chat') return;
    if (previousHeight.current) {
      feed.current.scrollTop += feed.current.scrollHeight - previousHeight.current;
      previousHeight.current = 0;
    } else if (bottom.current && !search) feed.current.scrollTop = feed.current.scrollHeight;
  },[latest,extra,filter,search,tab,favorites]);
  const earlier = async () => {
    if (!messages.length || loading) return;
    setLoading(true);
    setError('');
    try {
      const page = await client.request<HistoryPage>('/history?before=' + messages[0].id);
      previousHeight.current = feed.current?.scrollHeight ?? 0;
      setExtra(items => ({ more:page.more, revision:room.historyRevision,
        messages:[...page.messages,...(items?.revision===room.historyRevision?items.messages:[])] }));
    } catch (err) { setError((err as Error).message); }
    finally { setLoading(false); }
  };
  return <div className={'live-thread' + (publish?' live-publish':'')}>
    {publish ? <div className="live-intro"><Radio/><h2>給所有會員的日常</h2>
      <p>文字、圖片與語音發布後會存進{creator.name}的聊天室，所有有權限的粉絲都看得到。</p></div> :
      <>
        <div className="live-filters">
          {owner && <button aria-pressed={filter} onClick={() => setFilter(value => !value)}>{filter?'顯示全部':'只看粉絲'}</button>}
          <button aria-pressed={favorites} aria-label="只看收藏" onClick={() => setFavorites(value=>!value)}>
            <Bookmark size={14} fill={favorites?'currentColor':'none'}/>收藏 {saved.size}</button>
          <label><Search size={14}/><input type="search" aria-label="搜尋聊天訊息" value={search}
            placeholder="搜尋已載入的留言" onChange={e => setSearch(e.target.value)}/></label>
          {owner && <button onClick={settings}><ShieldCheck size={15}/>禁忌詞</button>}
        </div>
        <div className="live-feed" ref={feed} role="log" aria-live="polite" aria-label="聊天室訊息"
          onScroll={e => { const node=e.currentTarget; bottom.current = node.scrollHeight-node.scrollTop-node.clientHeight < 70; }}>
          {(extra?.more ?? room.more) && <button className="live-older" disabled={loading} onClick={earlier}>載入更早的訊息</button>}
          {!visible.length && <div className="live-empty"><MessageCircle size={28}/>
            <h3>{favorites?'已載入的訊息中沒有符合的收藏':search || filter ? '沒有符合的留言' : owner ? '向大家說聲嗨吧！' : '今天想和'+creator.name+'分享什麼？'}</h3>
            <p>{favorites?'點訊息旁的 ⋯ 即可收藏，也可以載入更早的訊息。':owner ? '你的訊息會廣播給所有會員。' : '只有你和這位創作者看得到你的留言。'}</p></div>}
          {visible.map(item => {
            const own = item.mine;
            return <article key={item.id} className={own?'live-own':''}>
              <div className="live-meta"><strong>{own?'你':item.name}</strong>
                {item.broadcast && <span><Radio size={12}/>全員廣播</span>}
                <time title={new Date(item.time).toLocaleString('zh-TW')}>{dateLabel(item.time)}</time>
                {saved.has(item.id) && <Bookmark size={13} fill="currentColor"/>}
                <MessageMenu key={String(item.recalled)} item={item} artist={creator.id} saved={saved.has(item.id)}
                  act={client.act} notice={notice}/></div>
              {item.recalled && <small className="message-recalled">{own?'你已收回訊息':'對方已收回訊息'}</small>}
              {item.text && <p>{item.text}</p>}
              {item.attachments.map(file => <ChatMedia key={file.id} artist={creator.id} file={file}
                author={own?'你':item.name}/>)}
            </article>;
          })}
        </div>
      </>}
    {error && <p className="live-alert" role="alert">{error}</p>}
    <ChatComposer act={client.act} owner={owner} sender={user.displayName} artist={creator.name} access={room.access}
      publish={publish} hidden={tab==='rewards'} sent={points => {
        setFilter(false);
        setFavorites(false);
        setSearch('');
        bottom.current = true;
        if (points) notice('首次留言任務完成，獲得 ' + points + ' 點！');
        if (publish) { notice('已發布到日常聊天室。'); sent(); }
        if (feed.current) feed.current.scrollTop = feed.current.scrollHeight;
      }}/>
  </div>;
}

export default function LiveRoom({ user,creator,artists,tab,onTab,choose,profile,settings,notice }: Props) {
  const client = useRoom(user,creator.id);
  const { room, live, error } = client;
  const fan = user.role === 'fan';
  const side = fan && artists && <nav className="live-artists surface" aria-label="切換聊天室">
    <h1>我的聊天室</h1>
    {artists.map(artist => <button key={artist.id} aria-pressed={creator.id===artist.id} onClick={() => choose?.(artist.id)}>
      <span className={'portrait '+artist.color} style={portraitStyle(artist)}/><span>{artist.name}<small>{artist.en}</small></span>
    </button>)}
    <p><ShieldCheck size={17}/> 不同藝人的留言和點數分開保存，其他粉絲看不到你的留言。</p>
  </nav>;
  const target = tab==='rewards'?'chat':'rewards';
  return <div className={'live-layout '+(fan?'fan-layout':'owner-layout')}>
    {side}
    <section className={'live-main surface mode-'+tab}>
      <header className="live-head">
        <button className="live-person" onClick={profile} title="查看藝人頁">
          <span className={'portrait '+creator.color} style={portraitStyle(creator)}/>
          <span><strong>{creator.name}<ArrowUpRight size={14}/></strong>
            <small className={live && !error?'live-ok':''}>{live && !error?'即時連線':error?'連線異常':'連線中…'}</small></span>
        </button>
        <button className="live-switch" onClick={()=>onTab(target)}>{tab==='rewards'?<MessageCircle size={16}/>:<Gift size={16}/>}
          {tab==='rewards'?'回到聊天室':fan?'任務與兌換':'活動與核銷'}
          {room?.wallet && tab!=='rewards' && <b>{room.wallet.balance} 點</b>}</button>
      </header>
      {error && <div role="alert" className="live-alert">{error}<button onClick={client.retry}>重新連線</button></div>}
      {!room && !error && <p className="workspace-message">正在載入聊天室…</p>}
      {room && tab==='chat' && room.campaign && <button className="live-task" onClick={()=>onTab('rewards')}>
        <Sparkles size={15}/><strong>{room.campaign.title}</strong>
        {room.wallet ? <span>{!room.wallet.chatted?'首次留言 +'+room.campaign.firstMessage+' 點':
          !room.wallet.checkedIn?'今日簽到 +'+room.campaign.checkIn+' 點':'今日任務完成'}
          {room.wallet.chatted && room.wallet.checkedIn && <Check size={13}/>}</span>
          :<span>{room.stats?.participants} 人參與 · {room.stats?.claimed} 筆兌換</span>}</button>}
      {room && tab==='rewards' && <Activities room={room} name={creator.name} act={client.act}
        chat={()=>onTab('chat')} notice={notice}/>}
      {room && <div className="live-discussion" hidden={tab==='rewards'}>
        <Conversation key={room.historyFrom} room={room} client={client} user={user} creator={creator} settings={settings}
          tab={tab} notice={notice} sent={()=>onTab('chat')}/>
      </div>}
    </section>
  </div>;
}
