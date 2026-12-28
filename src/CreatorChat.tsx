import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { CheckCheck, MessageCircle, Radio, Search, Settings2, ShieldCheck, Users } from 'lucide-react';
import MessageComposer from './MessageComposer';
import MessageContent, { type BroadcastMessage, type InboxMessage, type MessagePayload } from './MessageContent';
import { containsBlockedTerm, type CreatorId, type ModerationRules } from './membership';

type Props = {
  creator: { id: CreatorId; name: string; en: string; index: number; color: string; members: number };
  fans: { name: string; text: string }[];
  incoming: InboxMessage[];
  broadcasts: BroadcastMessage[];
  rules: ModerationRules;
  onSend: (payload: MessagePayload) => void;
  onSettings: () => void;
};
type StreamItem = MessagePayload & { id: string; name: string; time: string; createdAt: number; author: 'creator' | 'fan' };

export default function CreatorChat({ creator, fans, incoming, broadcasts, rules, onSend, onSettings }: Props) {
  const [filter, setFilter] = useState<'all' | 'fans'>('all');
  const [search, setSearch] = useState('');
  const feed = useRef<HTMLDivElement>(null);
  const messages: StreamItem[] = [
    { id: 'welcome', name: creator.name, text: '早安 ☀️ 今天也有好多小事想和你分享。先送你一點出門前的小小能量！', attachments: [], time: '09:12', createdAt: 0, author: 'creator' },
    { id: 'voice', name: creator.name, text: '給今天的你，一點溫柔。', attachments: [{ kind: 'voice', name: '今日語音', duration: 32 }], time: '09:13', createdAt: 1, author: 'creator' },
    ...fans.slice(0, 1).map((fan, i): StreamItem => ({ ...fan, id: `fan-${i}`, attachments: [], time: '09:16', createdAt: 2, author: 'fan' })),
    { id: 'photo', name: creator.name, text: '路上的天空好漂亮，把這片溫柔留一半給你。你今天遇到什麼開心的小事了嗎？', attachments: [{ kind: 'image', name: '今日天空' }], time: '09:18', createdAt: 3, author: 'creator' },
    ...fans.slice(1).map((fan, i): StreamItem => ({ ...fan, id: `fan-${i + 1}`, attachments: [], time: `09:${20 + i * 7}`, createdAt: 4 + i, author: 'fan' })),
    ...incoming.map((message): StreamItem => ({ ...message, author: 'fan' })),
    ...broadcasts.map((message): StreamItem => ({ ...message, id: message.messageId, name: creator.name, author: 'creator' })),
  ];
  messages.sort((a, b) => a.createdAt - b.createdAt);
  const hiddenCount = messages.filter(message => message.author === 'fan' && containsBlockedTerm(message.text, rules)).length;
  const visible = messages.filter(message => (filter === 'all' || message.author === 'fan') && (containsBlockedTerm(message.text, rules) && message.author === 'fan' ? !search : `${message.name}${message.text}`.toLowerCase().includes(search.toLowerCase())));
  useEffect(() => { const element = feed.current; if (element && !search && filter === 'all') element.scrollTo({ top: element.scrollHeight, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }); }, [incoming.length, broadcasts.length, creator.id, search, filter]);

  return <section className="creator-chat surface" aria-label="創作者日常聊天室">
    <header className="creator-chat-header"><span className={`portrait creator-chat-avatar ${creator.color}`} style={{ '--portrait-x': `${creator.index * 50}%` } as CSSProperties} /><div><h1>{creator.name}的日常聊天室</h1><p><span className="live-dot" />{creator.members} 位會員 · 創作者視角</p></div><button className="button secondary chat-rules-entry" onClick={onSettings}><Settings2 size={15} /><span>禁忌詞設定</span></button></header>
    <div className="creator-chat-info"><Radio size={15} /><p>你對所有會員說話，粉絲只看得到你與自己的訊息。</p></div>
    <div className="creator-stream-controls"><div className="feed-filter" aria-label="聊天內容篩選"><button className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}>所有訊息</button><button className={filter === 'fans' ? 'active' : ''} onClick={() => setFilter('fans')}>粉絲留言<span>{fans.length + incoming.length}</span></button></div><div className="search-box"><Search size={14} /><input aria-label="搜尋聊天訊息" value={search} placeholder="搜尋聊天內容" onChange={event => setSearch(event.target.value)} /></div></div>
    <div className="creator-stream" role="log" aria-label="創作者與粉絲訊息串" aria-live="polite" ref={feed}><div className="stream-date">今天 · 直播之外的日常</div>{visible.length ? visible.map((message, index) => {
      const hidden = message.author === 'fan' && containsBlockedTerm(message.text, rules);
      return <article key={message.id} className={`stream-message ${message.author === 'creator' ? 'stream-own' : 'stream-fan'} ${hidden ? 'stream-moderated' : ''}`} data-message-id={message.id}>
        {message.author === 'fan' && <span className={`fan-avatar tone-${index % 4}`}>{message.name[0]}</span>}
        <div className="stream-message-content"><div className="stream-author">{message.author === 'creator' ? '你' : message.name}<span>{message.author === 'creator' ? <><Users size={10} />所有會員</> : '僅你可見'}</span></div><div className="stream-bubble">{hidden ? <p className="moderated-placeholder"><ShieldCheck size={14} />此則留言已依禁忌詞設定隱藏</p> : <MessageContent text={message.text} attachments={message.attachments} />}</div><time>{message.time}{message.author === 'creator' && <><CheckCheck size={11} />已分享</>}</time></div>
      </article>;
    }) : <div className="inbox-empty"><MessageCircle size={25} /><h3>沒有符合的訊息</h3><p>試試其他名稱或關鍵字。</p></div>}</div>
    <div className="creator-send-audience"><Users size={13} /><strong>傳送給所有會員</strong><span>{rules.enabled ? `禁忌詞保護已開啟${hiddenCount ? ` · 已隱藏 ${hiddenCount} 則` : ''}` : '禁忌詞保護已暫停'}</span></div>
    <MessageComposer key={creator.id} label="傳送給所有會員" placeholder="看完大家的留言，想說點什麼？" sendLabel="送出給所有會員" hint="訊息會同步到每位會員的個人聊天室。" onSend={onSend} />
  </section>;
}
