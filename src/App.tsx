import { useEffect, useRef, useState, type ReactNode } from 'react';
import Atmosphere from './Atmosphere';
import ArtistCard from './ArtistCard';
import ArtistLogo from './ArtistLogo';
import Voice from './Voice';
import MessageComposer from './MessageComposer';
import CreatorChat from './CreatorChat';
import LiveRoom, { type LiveTab } from './LiveRoom';
import CreatorSettings from './CreatorSettings';
import StudioEditor from './StudioEditor';
import AdminCenter from './AdminCenter';
import { AccountTools, LoginForm, roleName, useAccount } from './Account';
import MembershipBook from './MembershipBook';
import GlassSelect from './GlassSelect';
import Rankings from './Rankings';
import DiscoveryFilters, { type CategoryMode } from './DiscoveryFilters';
import { portraitStyle, type Catalog, type Creator } from './discoveryData';
import CatalogGate, { offlineDemo } from './CatalogGate';
import MessageContent, { type MessagePayload, type BroadcastMessage } from './MessageContent';
import { containsBlockedTerm, money, priceLabel, startingPrice, type CreatorId, type MembershipTier, type TierCatalog } from './membership';
import {
  ArrowLeft, ArrowRight, ArrowUpRight, Bell, CalendarDays, Check, CheckCheck,
  CheckCircle2, Clock3, Compass, CreditCard, Download,
  Headphones, Heart, HelpCircle, Image as ImageIcon, LayoutDashboard, LockKeyhole,
  MessageCircle, Mic, MoreHorizontal, PenLine, Plus, Search, Send,
  ShieldCheck, Sparkles, Star, Users, X, Settings2, TrendingUp,
} from 'lucide-react';

type Page = 'discover' | 'rankings' | 'profile' | 'chat' | 'memberships' | 'studio' | 'admin';
type StudioTab = 'overview' | 'publish' | 'inbox' | 'settings';
const formatTime = () => new Date().toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false });

function Brand({ compact = false }: { compact?: boolean }) {
  return <div className="brand"><span className="brand-mark"><svg viewBox="0 0 40 40" fill="none" aria-hidden="true"><ellipse cx="20" cy="20" rx="17" ry="7" transform="rotate(-35 20 20)" stroke="currentColor" strokeWidth="1.2" /><path d="M20 8l2.8 9.2L32 20l-9.2 2.8L20 32l-2.8-9.2L8 20l9.2-2.8L20 8Z" fill="currentColor" /><circle cx="32" cy="11" r="2" fill="currentColor" /></svg></span>{!compact && <span>STARSEA<small>星海</small></span>}</div>;
}
function Portrait({ creator, className = '', children }: { creator: Creator; className?: string; children?: ReactNode }) {
  return <div className={`portrait ${creator.color} ${className}`} role="img" aria-label={`${creator.name}的虛構角色插畫`} style={portraitStyle(creator)}>{children}</div>;
}
function Avatar({ creator, size = '', status = false }: { creator: Creator; size?: string; status?: boolean }) {
  return <div className={`avatar-wrap ${size}`}><Portrait creator={creator} className="avatar" />{status && <span className="online-dot" />}</div>;
}
function Pill({ children, tone = '' }: { children: ReactNode; tone?: string }) { return <span className={`pill ${tone}`}>{children}</span>; }
function Empty({ title, detail, children }: { title: string; detail: string; children?: ReactNode }) {
  return <div className="empty-state"><span className="empty-icon"><Sparkles size={26} /></span><h3>{title}</h3><p>{detail}</p>{children}</div>;
}
function Modal({ title, children, onClose, className = '' }: { title: string; children: ReactNode; onClose: () => void; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose); close.current = onClose;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    box.current?.querySelector<HTMLElement>('button, input, select, textarea, [tabindex="0"]')?.focus();
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close.current();
      if (event.key === 'Tab') {
        const nodes = Array.from(box.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select, textarea, [tabindex="0"]') ?? []);
        const first = nodes[0], last = nodes[nodes.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    };
    document.addEventListener('keydown', handler);
    return () => { document.body.style.overflow = overflow; document.removeEventListener('keydown', handler); previous?.focus(); };
  }, []);
  return <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}><div ref={box} className={`modal ${className}`} role="dialog" aria-modal="true" aria-labelledby="modal-title"><div className="modal-top"><h2 id="modal-title">{title}</h2><button className="icon-button" onClick={onClose} aria-label="關閉視窗"><X size={20} /></button></div>{children}</div></div>;
}
export default function App() {
  return <CatalogGate>{data => <StarSea {...data} />}</CatalogGate>;
}

function StarSea({ creators: original, initialTiers, initialRules }: Catalog) {
  const [creators, setCreators] = useState(original);
  const user = useAccount(offlineDemo);
  const [loginOpen, setLoginOpen] = useState(false);
  const managed = user?.role === 'creator' && creators.find(c => c.id === user.creatorId);
  const canEdit = offlineDemo || !!managed;
  const canAdmin = offlineDemo || user?.role === 'admin';
  const primary = creators[0];
  const secondary = creators.find(c => c.slug === 'nagi') ?? creators[1] ?? primary;
  const findCreator = (id: CreatorId) => creators.find(c => c.id === id)!;
  const demoTier = initialTiers[secondary.id][0];
  const allowedPages: Page[] = ['discover', 'rankings', 'profile', 'chat', 'memberships', 'studio', 'admin'];
  const initialPage = window.location.hash.slice(1) as Page;
  const [page, setPage] = useState<Page>(allowedPages.includes(initialPage) ? initialPage : 'discover');
  const [selectedId, setSelectedId] = useState<CreatorId>(primary.id);
  const [chatId, setChatId] = useState<CreatorId>(offlineDemo ? secondary.id : primary.id);
  const [liveTab, setLiveTab] = useState<LiveTab>('chat');
  const [memberPlans, setMemberPlans] = useState<Partial<Record<CreatorId, MembershipTier>>>(() => secondary.slug === 'nagi' && demoTier ? { [secondary.id]: demoTier } : {});
  const subscribed = Object.keys(memberPlans) as CreatorId[];
  const [tiers, setTiers] = useState<TierCatalog>(initialTiers);
  const [selectedTiers, setSelectedTiers] = useState<Record<CreatorId, string>>(() => Object.fromEntries(creators.map(c => [c.id, initialTiers[c.id][0]?.id ?? ''])));
  const [rules, setRules] = useState(initialRules);
  const [demoCreatorId, setStudioCreatorId] = useState<CreatorId>(primary.id);
  const studioCreatorId = managed ? managed.id : demoCreatorId;
  const [settingsSection, setSettingsSection] = useState<'moderation' | 'tiers'>(offlineDemo ? 'moderation' : 'tiers');
  const [cancelled, setCancelled] = useState<CreatorId[]>([]);
  const [subscribeModal, setSubscribeModal] = useState<{ creatorId: CreatorId; tier: MembershipTier } | null>(null);
  const [subscriptionStep, setSubscriptionStep] = useState<'confirm' | 'success'>('confirm');
  const [accepted, setAccepted] = useState(false);
  const [cancelModal, setCancelModal] = useState<CreatorId | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [notifications, setNotifications] = useState(true);
  const [toast, setToast] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('全部');
  const [categoryMode, setCategoryMode] = useState<CategoryMode>('content');
  const [artistOrder, setArtistOrder] = useState('featured');
  const [studioTab, setStudioTab] = useState<StudioTab>(offlineDemo ? 'inbox' : 'settings');
  const [sent, setSent] = useState<(MessagePayload & { id: CreatorId; messageId: string; time: string; createdAt: number })[]>([]);
  const [broadcasts, setBroadcasts] = useState<BroadcastMessage[]>([]);
  const [chatMenu, setChatMenu] = useState(false);
  const [liked, setLiked] = useState(false);
  const [draft, setDraft] = useState('今天路過一家小花店，買了一束小雛菊。\n把今天遇見的溫柔，也分一點給你 🌼');
  const [postType, setPostType] = useState('文字');
  const [adminTab, setAdminTab] = useState('創作者');
  const [adminQuery, setAdminQuery] = useState('');
  const [resolved, setResolved] = useState(false);
  const [adminFilter, setAdminFilter] = useState('全部狀態');
  const [chatNotifications, setChatNotifications] = useState(true);
  const chatEnd = useRef<HTMLDivElement>(null);
  const creator = findCreator(selectedId);
  const chatCreator = findCreator(chatId);
  const studioCreator = findCreator(studioCreatorId);
  const isMember = subscribed.includes(chatId);
  const notice = (text: string) => setToast(text);
  const navigate = (next: Page) => { setPage(next); setChatMenu(false); window.location.hash = next; window.scrollTo({ top: 0, behavior: 'instant' }); };
  const viewCreator = (id: CreatorId) => { setSelectedId(id); navigate('profile'); };
  const openChat = (id: CreatorId, tab: LiveTab = 'chat') => {
    if (!offlineDemo && user?.role === 'creator' && managed) {
      setStudioTab(tab === 'rewards' ? 'overview' : 'inbox');
      navigate('studio');
      return;
    }
    setLiveTab(tab); setChatId(id); navigate('chat');
  };
  const showMembershipPlans = () => document.querySelector('.membership-book')?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  const startSubscription = (id: CreatorId, tier: MembershipTier) => { setSubscriptionStep('confirm'); setAccepted(false); setSubscribeModal({ creatorId: id, tier }); };
  const openCreatorSettings = (section: 'moderation' | 'tiers') => { setSettingsSection(section); setStudioTab('settings'); };
  const sendBroadcast = (payload: MessagePayload) => setBroadcasts(items => [...items, { ...payload, creatorId: studioCreatorId, messageId: crypto.randomUUID(), time: formatTime(), createdAt: Date.now() }]);
  useEffect(() => { const handle = () => { const p = window.location.hash.slice(1) as Page; if (allowedPages.includes(p)) setPage(p); }; window.addEventListener('hashchange', handle); return () => window.removeEventListener('hashchange', handle); }, []);
  useEffect(() => { if (!toast) return; const timer = window.setTimeout(() => setToast(''), 4200); return () => window.clearTimeout(timer); }, [toast]);
  useEffect(() => { if (page === 'studio') window.scrollTo({ top: 0, behavior: 'instant' }); }, [studioTab, studioCreatorId, page]);
  useEffect(() => { chatEnd.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'nearest' }); }, [sent, broadcasts, chatId, page]);
  const role = page === 'studio' && canEdit ? 'creator' : page === 'admin' && canAdmin ? 'admin' : 'fan';
  const visibleCreators = creators.filter(c => {
    const facets = c;
    const text = [c.name, c.en, ...c.tags, ...facets.content, ...facets.mood, ...facets.format].join(' ').toLowerCase();
    return text.includes(query.trim().toLowerCase()) && (filter === '全部' || facets[categoryMode].includes(filter));
  }).sort((a, b) => artistOrder === 'newest' ? b.joinedOn.localeCompare(a.joinedOn) : a.index - b.index);
  const names = ['小宇', '海鹽奶蓋', '一顆星星', '阿鹿'];
  const fanTexts = ['今天也辛苦了！聽到你的晚安語音，覺得整天都被治癒了 ☁️', '小雛菊好可愛，謝謝你分享日常！', '今天的歌回超好聽，期待下一次！', '下次可以分享最近在玩的遊戲嗎？'];
  const inboxCount = names.length + sent.filter(item => item.id === studioCreatorId).length;

  function renderDiscover() {
    return <div className="discover-layout">
      <section className="hero-scene">
        <div className="hero-topline"><span>BEYOND THE STREAM.</span><span>日常互動・會員訂閱</span></div>
        <div className="hero-main">
          <div className="hero-copy">
            <p className="eyebrow"><span />YOUR PEOPLE. A LITTLE CLOSER.</p>
            <h1>在直播之外，<br /><span>和你更近一點。</span></h1>
            <p className="welcome-description">一句訊息、一段聲音，還有只想分享給你的小事。<br />訂閱喜歡的創作者，走進他們的日常。</p>
            <div className="hero-actions"><button className="button primary" onClick={() => viewCreator(primary.id)}>遇見你的星光 <ArrowUpRight size={18} /></button><button className="button secondary" onClick={() => openChat(secondary.id)}><MessageCircle size={17} />打開我的聊天室</button></div>
            <div className="hero-proof"><div className="avatar-stack">{creators.map(c => <Avatar key={c.id} creator={c} />)}</div><div><strong>喜歡，有了新的距離。</strong><span>{creators.length} 位創作者，正在分享直播之外的自己。</span></div></div>
          </div>
          <div className="hero-visual">
            <span className="visual-coordinate">{primary.name}的日常</span>
            <button className="hero-dossier" onClick={() => viewCreator(primary.id)} aria-label={`認識${primary.name} ${primary.en}`}>
              <Portrait creator={creators[0]} className="hero-portrait" />
              <div className="dossier-top"><span><i />直播之外的相伴</span><ArrowUpRight size={20} /></div>
              <div className="dossier-bottom"><span>{primary.name} <small>{primary.en}</small></span><span>{primary.tags.join(' / ')}</span></div>
            </button>
            <div className="hero-signal"><div className="signal-heading"><span><Mic size={13} />來自{primary.name}的今日語音</span><span>JUST FOR YOUR DAY</span></div><p>「今天，也有好好照顧自己嗎？」</p><Voice light /></div>
            <span className="visual-caption">REAL MOMENTS, IN YOUR OWN ORBIT.</span>
          </div>
        </div>
        <div className="hero-bottom"><button className="scroll-cue" onClick={() => document.getElementById('creators')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })}><span className="scroll-line" />往下認識藝人<ArrowRight size={14} /></button><span>讓喜歡，不只發生在開台的時候。</span><span>01 — 03</span></div>
      </section>
      <section className="discover-creators" id="creators">
        <div className="section-heading editorial-heading"><div><h2>你的下一段日常。</h2><p>找到想一起分享生活的那個人。</p></div><div className="discovery-heading-links"><button className="button secondary" onClick={() => navigate('rankings')}><TrendingUp size={17} />近期熱度</button></div></div>
        <DiscoveryFilters mode={categoryMode} filter={filter} query={query} order={artistOrder} count={visibleCreators.length} onMode={mode => { setCategoryMode(mode); setFilter('全部'); }} onFilter={setFilter} onQuery={setQuery} onOrder={setArtistOrder} />
        <div className="creator-grid" data-count={visibleCreators.length}>{visibleCreators.map(c => <ArtistCard key={c.id} artistId={c.slug} name={`${c.name} ${c.en}`} onOpen={() => viewCreator(c.id)}>
          <div className="creator-edition"><span>{c.content[0]}</span><span>{c.en}</span></div>
          <div className="artist-stage">
            <div className="artist-backplate" aria-hidden="true" />
            <svg className="artist-frame" viewBox="0 0 400 388" preserveAspectRatio="none" aria-hidden="true">
              <path d="M40 1H378L399 22V345L363 387H1V40Z" />
              <path className="frame-accent" d="M1 84V40L40 1H92M333 387H363L399 345V316" />
              <path className="frame-detail" d="M1 184H8M1 192H5M293 387H307" />
            </svg>
            <div className="creator-card-art"><Portrait creator={c} /><span className="portrait-label"><i />日常更新中</span></div>
            <div className="artist-identity"><span className="artist-logo"><ArtistLogo artistId={c.slug} /></span><div className="artist-wordmark"><span>{c.mood[0]}</span><h3>{c.name}<small>{c.en}</small></h3></div></div>
          </div>
          <div className="creator-card-body"><p>{c.title}</p><div className="tag-row">{c.tags.map(t => <span key={t}>{t}</span>)}</div><div className="creator-card-bottom"><span><Users size={14} />{c.members} 人在這裡相伴</span><strong>{tiers[c.id].length ? <>NT${money(startingPrice(tiers[c.id])!)} <small>起 / 月</small></> : '暫停新訂閱'}</strong></div></div>
        </ArtistCard>)}</div>
        {visibleCreators.length === 0 && <Empty title="還沒找到這道星光" detail="試著輸入藝名，或選擇其他分類。"><button className="button secondary" onClick={() => { setQuery(''); setFilter('全部'); }}>顯示所有創作者</button></Empty>}
      </section>
      <section className="daily-section"><div className="section-heading editorial-heading"><div><p className="eyebrow">02 / A GLIMPSE OF EVERYDAY</p><h2>先聽見，再靠近。</h2><p>一些直播之外，值得停留的片刻。</p></div><Pill>公開內容預覽</Pill></div><div className="daily-grid">
        <article className="daily-card"><div className="post-author"><Avatar creator={creators[0]} /><div><strong>{primary.name} <span>{primary.en}</span><CheckCircle2 size={14} /></strong><small>今天 09:12 · 語音日常</small></div><span className="post-icon"><Headphones size={21} /></span></div><p>送你一點出門前的小小能量。<br />今天也慢慢來，我們都會很好的。</p><Voice /><div className="post-foot"><button onClick={() => setLiked(!liked)} className={liked ? 'liked' : ''} aria-label={liked ? '取消喜歡' : '喜歡這則內容'}><Heart size={16} fill={liked ? 'currentColor' : 'none'} />{liked ? 49 : 48}</button><button onClick={() => viewCreator(primary.id)}>走進{primary.name}的日常 <ArrowRight size={16} /></button></div></article>
        <article className="daily-photo-card"><div className="sky-photo"><span className="photo-caption">a little piece of today.</span><span className="photo-coordinate">25°02′ N / 121°33′ E</span></div><div className="photo-card-info"><Avatar creator={secondary} /><div><strong>把今天的天空，留一半給你。</strong><small>{secondary.name} {secondary.en} · 生活碎片</small></div><button className="icon-button" aria-label={`查看${secondary.name}的日常`} onClick={() => viewCreator(secondary.id)}><ArrowUpRight size={20} /></button></div></article>
      </div></section>
      <section className="membership-strip"><div><p className="eyebrow">YOUR OWN LITTLE UNIVERSE</p><h2>你的星海，已經亮起。</h2><p>目前有 {subscribed.length} 位創作者，與你分享日常。</p></div><div className="strip-avatars">{subscribed.map(id => <button key={id} onClick={() => openChat(id)} aria-label={`進入${findCreator(id).name}的聊天室`}><Avatar creator={findCreator(id)} size="large" status /></button>)}</div><button className="button secondary" onClick={() => navigate('memberships')}>查看我的訂閱 <ArrowUpRight size={17} /></button></section>
    </div>;
  }



  function renderProfile() {
    return <div className="profile-page"><button className="back-button" onClick={() => navigate('discover')}><ArrowLeft size={16} />回到探索</button><div className="profile-layout"><div><section className={`profile-hero ${creator.color}`} aria-label={`${creator.name}的角色肖像`}><div className="profile-hero-copy"><Pill>STARSEA CREATOR <CheckCircle2 size={12} /></Pill><h1>{creator.name}<span>{creator.en}</span></h1><p>{creator.title}</p><div className="tag-row">{creator.tags.map(t => <span key={t}>{t}</span>)}</div><span className="profile-star">✧</span></div><Portrait creator={creator} className="profile-portrait" /></section>{!offlineDemo && user?.role === 'fan' && <div className="club-links">
      <button className="button secondary" onClick={() => openChat(creator.id)}><MessageCircle size={16}/>前往聊天室</button>
      <button className="button secondary" onClick={() => openChat(creator.id,'rewards')}><Sparkles size={16}/>任務與兌換</button>
    </div>}<section className="about-creator"><div className="section-heading"><h2>關於我的小小宇宙</h2><Sparkles size={19} /></div><p>{creator.intro}</p><div className="creator-facts"><span><Users size={16} /><strong>{creator.members}</strong> 位星光會員</span><span><CalendarDays size={16} />每週 3–5 次日常分享</span></div></section><section><div className="section-heading"><div><h2>先靠近一點點</h2><p>這些是你可以在這裡遇見的日常。</p></div><Pill>公開內容範例</Pill></div><article className="daily-card profile-post"><div className="post-author"><Avatar creator={creator} /><div><strong>{creator.name} {creator.en}<CheckCircle2 size={13} /></strong><small>今天 09:12 · 語音日常</small></div><Pill>公開預覽</Pill></div><p>早安，今天也一起好好生活吧。<br />出門之前，送你一點小小的勇氣 ☁️</p><Voice /><div className="post-foot"><span><Headphones size={14} />語音互動示範 · 無實際音訊</span><Heart size={16} /></div></article><div className="locked-preview"><div className="locked-preview-art sky-photo" /><div><Pill><LockKeyhole size={12} />會員限定</Pill><h3>還有好多小日常，想慢慢說給你聽。</h3><p>生活照片、睡前語音，還有那些突然想到的小事。</p><button className="text-button" onClick={() => subscribed.includes(creator.id) ? openChat(creator.id) : showMembershipPlans()}>{subscribed.includes(creator.id) ? '前往聊天室' : '查看所有會員等級'}<ArrowRight size={15} /></button></div></div></section></div><aside className="profile-plan"><MembershipBook key={creator.id} tiers={tiers[creator.id]} selectedId={selectedTiers[creator.id]} memberTierId={memberPlans[creator.id]?.id} onSelect={id => setSelectedTiers(items => ({ ...items, [creator.id]: id }))} onJoin={tier => startSubscription(creator.id, tier)} onOpenChat={() => openChat(creator.id)} /><p className="fiction-note">{offlineDemo ? '角色、方案與內容皆為虛構展示。' : '公開方案由創作者維護，訂閱展示不會扣款。'}</p></aside></div></div>;
  }

  function renderChat() {
    if (!offlineDemo) {
      if (user?.role !== 'fan') return <section className="surface live-gate">
        <MessageCircle size={30}/><h2>{user?.role === 'creator' ? '創作者日常聊天室' : '我的聊天室'}</h2>
        <p>{user?.role === 'admin' ? '管理者可查看活動統計，不能讀取個人訊息。' : '粉絲的留言只有本人與創作者能看到。活動點數與兌換依藝人分開保存。'}</p>
        {user?.role === 'creator' ? <button className="button primary" onClick={() => openChat(studioCreatorId)}>進入我的工作室</button> :
          user ? <button className="button secondary" onClick={() => navigate('admin')}>回管理中心</button> :
          <button className="button primary" disabled={user === undefined} onClick={() => setLoginOpen(true)}>登入粉絲帳號</button>}
      </section>;
      return <LiveRoom key={user.id+chatId} user={user} creator={chatCreator} artists={creators}
        choose={setChatId} profile={() => viewCreator(chatId)} tab={liveTab} onTab={setLiveTab} notice={notice}/>;
    }
    const liveMessages = [
      ...sent.filter(item => item.id === chatId).map(item => ({ ...item, key: item.messageId, author: 'fan' as const })),
      ...broadcasts.filter(item => item.creatorId === chatId && isMember).map(item => ({ ...item, key: item.messageId, author: 'creator' as const })),
    ].sort((a, b) => a.createdAt - b.createdAt);
    return <div className="chat-workspace"><aside className="chat-list"><div className="chat-list-heading"><h1>我的聊天室<span>✧</span></h1><p>喜歡的人，都在這裡。</p></div><div className="chat-list-label">正在相伴 <span>{subscribed.length}</span></div>{[...subscribed, ...creators.map(c => c.id).filter(id => !subscribed.includes(id))].map(id => { const c = findCreator(id), member = subscribed.includes(id); return <button className={`chat-list-item ${chatId === id ? 'active' : ''}`} key={id} onClick={() => setChatId(id)}><Avatar creator={c} status={member} /><div><div><strong>{c.name}</strong><span>{member ? '09:12' : <LockKeyhole size={13} />}</span></div><p>{member ? '今天也有好多小事想分享 ☁️' : '訂閱後，開啟你們的日常'}</p></div></button>; })}<div className="chat-list-note"><ShieldCheck size={16} /><p>你只會看見創作者與自己的訊息。<br />其他粉絲看不到你的留言。</p></div></aside>
      <section className="conversation"><div className="conversation-header"><Avatar creator={chatCreator} /><button className="chat-creator-name" onClick={() => viewCreator(chatId)}><strong>{chatCreator.name} <small>{chatCreator.en}</small> <CheckCircle2 size={14} /></strong><span>日常聊天室 · {memberPlans[chatId]?.name ?? '內容預覽'}</span></button><div className="conversation-actions"><button className="icon-button" aria-label={chatNotifications ? '關閉聊天室通知' : '開啟聊天室通知'} onClick={() => { setChatNotifications(v => !v); notice(chatNotifications ? '已關閉此聊天室的示範通知' : '已開啟此聊天室的示範通知'); }}><Bell size={18} className={!chatNotifications ? 'muted-icon' : ''} /></button><button className="icon-button" aria-label="聊天室選單" aria-expanded={chatMenu} onClick={() => setChatMenu(!chatMenu)}><MoreHorizontal size={21} /></button>{chatMenu && <div className="popover chat-popover"><button onClick={() => { setChatMenu(false); viewCreator(chatId); }}>查看創作者介紹</button><button onClick={() => { setChatMenu(false); notice('已送出示範檢舉，沒有提交任何真實資料'); }}>檢舉內容</button></div>}</div></div>
      <div className="conversation-body"><div className="chat-welcome"><span>✦</span><h3>想說的日常，就從這裡開始。</h3><p>創作者對會員分享日常；你的留言只給創作者看見。</p></div><div className="date-divider"><span>今天</span></div>
        <div className="chat-message"><Avatar creator={chatCreator} /><div className="message-content"><span className="message-author">{chatCreator.name}<span>日常分享</span></span><div className="message-bubble">早安 ☀️ 今天也有好多小事想和你分享。<br />先送你一點出門前的小小能量！</div><span className="message-time">09:12</span></div></div>
        <div className="chat-message"><div className="avatar-spacer" /><div className="message-content"><div className="message-bubble voice-bubble"><span className="voice-caption"><Mic size={13} />給今天的你，一點溫柔</span><Voice /><small className="audio-note">播放動畫示意，無實際音訊</small></div><span className="message-time">09:13</span></div></div>
        <div className="chat-message"><Avatar creator={chatCreator} /><div className="message-content"><div className="message-bubble image-bubble"><div className="sky-photo chat-photo"><span>☁</span></div><p>路上的天空好漂亮，把這片溫柔留一半給你。<br />你今天遇到什麼開心的小事了嗎？</p></div><span className="message-time">09:18</span></div></div>
        {!isMember && <div className="chat-unlock"><LockKeyhole size={21} /><h3>讓日常，繼續說下去。</h3><p>選擇{chatCreator.name}的會員方案，接收分享並留下訊息。</p><button className="button primary" onClick={() => viewCreator(chatId)}>{tiers[chatId].length ? `查看 ${tiers[chatId].length} 種會員等級` : '查看藝人頁'}<ArrowRight size={15} /></button></div>}
        {liveMessages.map(item => <div className={`chat-message ${item.author === 'fan' ? 'own' : ''}`} key={item.key}>{item.author === 'creator' && <Avatar creator={chatCreator} />}<div className="message-content">{item.author === 'creator' && <span className="message-author">{chatCreator.name}<span>日常分享</span></span>}<div className="message-bubble"><MessageContent text={item.text} attachments={item.attachments} /></div><span className="message-time">{item.time} {item.author === 'fan' ? <><CheckCheck size={12} />已送出</> : '會員日常'}</span></div></div>)}<div ref={chatEnd} />
      </div><MessageComposer key={chatId} className="chat-composer" label="回覆創作者" placeholder={isMember ? `想對${chatCreator.name}說點什麼？` : '成為會員後，開啟你們的日常'} sendLabel="送出示範訊息" disabled={!isMember} hint={isMember ? '留言只給創作者及授權團隊看見；創作者統一分享訊息。' : '訂閱後即可留言；目前為公開內容預覽。'} validate={payload => containsBlockedTerm(payload.text, rules[chatId]) ? '這則訊息包含聊天室限制的詞語，請修改後再傳送。' : undefined} onSend={payload => setSent(items => [...items, { ...payload, id: chatId, messageId: crypto.randomUUID(), time: formatTime(), createdAt: Date.now() }])} /></section></div>;
  }

  function renderMemberships() {
    const total = subscribed.filter(id => !cancelled.includes(id)).reduce((amount, id) => amount + memberPlans[id]!.price, 0);
    return <div className="narrow-page"><div className="page-intro"><p className="eyebrow">MY LITTLE UNIVERSE</p><h1>正在相伴的星光</h1><p>每一份訂閱，都是想要再靠近一點的心意。</p></div>{!offlineDemo && user?.role === 'fan' && <section className="surface membership-perks">
      <h2>我的藝人點數</h2><p>選擇藝人查看專屬任務、可用點數和兌換紀錄。下方訂閱展示不會發點。</p>
      <div className="club-links">{creators.map(item => <button key={item.id} className="button secondary"
        onClick={() => openChat(item.id,'rewards')}><Sparkles size={15}/>{item.name}</button>)}</div>
    </section>}<div className="membership-summary"><div><span className="summary-icon"><Star size={22} /></span><div><small>我的有效訂閱</small><strong>{subscribed.length}<span>位創作者</span></strong></div></div><div><small>預計下期續訂金額</small><strong>NT${money(total)}<span>/ 月</span></strong></div><span className="summary-decoration">✧</span></div><div className="section-heading"><h2>我的訂閱</h2><span className="subtle">以下均為體驗資料</span></div><div className="membership-list">{subscribed.map(id => { const c = findCreator(id), ended = cancelled.includes(id), plan = memberPlans[id]!; return <article className="membership-card" key={id}><Portrait creator={c} className="membership-art" /><div className="membership-details"><div className="membership-title"><h3>{c.name} <small>{c.en}</small></h3><Pill tone={ended ? 'neutral' : 'green'}>{ended ? '已取消續訂' : '相伴中'}</Pill></div><p>{plan.name} · NT${money(plan.price)} / 月</p><div className="membership-dates"><span><CalendarDays size={14} />{ended ? '權益有效至' : '下次續訂日'}：2026/12/01</span><span><Heart size={14} />一起收藏日常</span></div><div className="membership-actions"><button className="button primary" onClick={() => openChat(id)}>前往聊天室<ArrowRight size={15} /></button><button className="text-button" onClick={() => { setSelectedTiers(items => ({ ...items, [id]: plan.id })); viewCreator(id); }}>查看會員分級</button><button className="text-button muted" onClick={() => { if (ended) { setCancelled(cancelled.filter(cid => cid !== id)); notice('已恢復示範自動續訂，不會實際扣款'); } else setCancelModal(id); }}>{ended ? '恢復自動續訂' : '管理續訂'}</button></div></div></article>; })}</div><div className="membership-info"><ShieldCheck size={21} /><div><h3>你可以隨時調整陪伴的步調。</h3><p>取消續訂後，本期剩餘時間仍可使用會員權益。本展示不會進行任何扣款。</p></div></div><button className="button secondary" onClick={() => navigate('discover')}><Plus size={16} />再遇見一位創作者</button></div>;
  }

  function renderStudio() {
    const c = studioCreator;
    const recent = broadcasts.filter(item => item.creatorId === c.id).slice().reverse();
    return <div className="studio-page"><div className="studio-context"><Avatar creator={c} /><div className="studio-identity"><span>正在管理</span>{offlineDemo ? <GlassSelect label="切換管理的創作者" compact value={studioCreatorId} options={creators.map(item => ({ value: item.id, label: `${item.name} ${item.en}`, description: item.title }))} onChange={value => setStudioCreatorId(value as CreatorId)} /> : <strong>{c.name}</strong>}</div><span>CREATOR STUDIO</span></div>
      {studioTab !== 'inbox' && <div className="page-intro"><p className="eyebrow">CREATOR STUDIO</p><h1>{studioTab === 'publish' ? '分享一點，今天的你。' : studioTab === 'settings' ? '照你的方式，經營陪伴。' : `早安，${c.name}！今天也慢慢發光。`}</h1><p>{studioTab === 'publish' ? '不用很盛大，小小的日常就很好。' : studioTab === 'settings' ? '設定聊天的界線，也為粉絲找到喜歡的位置。' : '分享、傾聽，再靠近一點。'}</p></div>}
      <div className="studio-tabs tabs">{([['inbox', '日常聊天室', MessageCircle], ['publish', '發布日常', PenLine], ['overview', '工作室總覽', LayoutDashboard], ['settings', '經營設定', Settings2]] as const).map(([key, label, Icon]) => <button key={key} className={studioTab === key ? 'active' : ''} onClick={() => setStudioTab(key)}><Icon size={15} />{label}</button>)}</div>
      {!offlineDemo && user && studioTab !== 'settings' && <LiveRoom key={user.id+c.id} user={user} creator={c}
        tab={studioTab === 'overview' ? 'rewards' : studioTab === 'publish' ? 'publish' : 'chat'}
        onTab={tab => setStudioTab(tab === 'rewards' ? 'overview' : 'inbox')}
        profile={() => viewCreator(c.id)} settings={() => openCreatorSettings('moderation')} notice={notice}/>}
      {offlineDemo && studioTab === 'inbox' && <CreatorChat key={c.id} creator={c} fans={names.map((name, i) => ({ name, text: fanTexts[i] }))} incoming={sent.filter(item => item.id === c.id).map(item => ({ id: item.messageId, name: '小星星', text: item.text, attachments: item.attachments, time: item.time, createdAt: item.createdAt }))} broadcasts={broadcasts.filter(item => item.creatorId === c.id)} rules={rules[c.id]} onSend={sendBroadcast} onSettings={() => openCreatorSettings('moderation')} />}
      {studioTab === 'settings' && !offlineDemo && <StudioEditor key={c.id} id={c.id} creatorName={c.name}
        section={settingsSection} onSection={setSettingsSection} rules={rules[c.id]}
        onRules={value => setRules(items => ({ ...items, [c.id]: value }))}
        onPublished={(edited, plans) => {
          setCreators(items => items.map(item => item.id === c.id ? { ...edited, index: item.index } : item));
          setTiers(items => ({ ...items, [c.id]: plans }));
          setSelectedTiers(items => ({ ...items, [c.id]: plans[0]?.id ?? '' }));
        }}
        onPreview={() => viewCreator(c.id)} onNotice={notice} />}
      {studioTab === 'settings' && offlineDemo && <CreatorSettings key={c.id} creatorName={c.name} section={settingsSection} onSection={setSettingsSection} rules={rules[c.id]} tiers={tiers[c.id]} onRules={value => setRules(items => ({ ...items, [c.id]: value }))} onTiers={value => setTiers(items => ({ ...items, [c.id]: value }))} onPreview={() => viewCreator(c.id)} onNotice={notice} />}
      {offlineDemo && studioTab === 'overview' && <><div className="stat-grid">{[{ label: '星光會員', value: String(c.members), detail: '一起收藏直播之外的日常', Icon: Users, color: 'lilac' }, { label: '會員等級', value: String(tiers[c.id].length), detail: priceLabel(tiers[c.id]), Icon: Star, color: 'sage' }, { label: '粉絲留言', value: String(inboxCount), detail: '到聊天室一起看看大家在說什麼', Icon: MessageCircle, color: 'peach' }].map(item => <div className="stat-card" key={item.label}><div><span>{item.label}</span><span className={`stat-icon ${item.color}`}><item.Icon size={19} /></span></div><strong>{item.value}</strong><small>{item.detail}</small></div>)}</div><div className="studio-overview-grid"><section className="surface recent-posts"><div className="section-heading"><h2>最近分享的日常</h2><button className="text-button" onClick={() => setStudioTab('publish')}>發布新內容<ArrowRight size={14} /></button></div>{[...recent.map(item => item.text || '圖片／語音日常'), '送你一點出門前的小小能量 ☁️', '把今天的天空，留一半給你。'].map((post, i) => <div className="recent-post" key={i}><span className={`post-type-icon ${i % 2 ? 'sage' : 'lilac'}`}>{i % 2 ? <ImageIcon size={19} /> : <Mic size={19} />}</span><div><strong>{post.slice(0, 38)}</strong><small>{i < recent.length ? '剛剛 · 本次展示發布' : '今天 09:12 · 所有會員'}</small></div><Pill tone="green">已分享</Pill></div>)}</section><section className="surface studio-plan"><span className="plan-icon"><Star size={23} /></span><h3>你的會員分級</h3><p>把每一份陪伴，取個喜歡的名字。</p><div className="studio-price">{tiers[c.id].length} <span>個會員等級</span></div>{tiers[c.id].slice(0, 4).map(item => <div className="studio-plan-line" key={item.id}><span>{item.name}</span><strong>NT${money(item.price)} / 月</strong></div>)}<button className="button secondary full" onClick={() => openCreatorSettings('tiers')}>編輯會員分級<Settings2 size={15} /></button></section></div><div className="studio-shortcuts"><button className="button secondary" onClick={() => setStudioTab('inbox')}><MessageCircle size={16} />進入日常聊天室</button><button className="button secondary" onClick={() => openCreatorSettings('moderation')}><ShieldCheck size={16} />管理禁忌詞</button></div></>}
      {offlineDemo && studioTab === 'publish' && <div className="publish-layout"><section className="surface publish-editor"><div className="section-heading"><h2>今天，想分享什麼？</h2><Pill>所有會員</Pill></div><div className="post-type-tabs">{[['文字', PenLine], ['圖片', ImageIcon], ['語音', Mic]].map(([label, Icon]) => { const I = Icon as typeof PenLine; return <button className={postType === label ? 'active' : ''} key={String(label)} onClick={() => setPostType(String(label))}><I size={19} />{String(label)}</button>; })}</div><label className="field-label" htmlFor="draft">日常內容</label><textarea id="draft" maxLength={1000} value={draft} onChange={event => setDraft(event.target.value)} placeholder="從一句想說的話開始…" /><div className="editor-meta"><span>分享一點今天的心情吧。</span><span>{draft.length}/1000</span></div>{postType !== '文字' && <button className="sample-attachment" onClick={() => notice(`已選用${postType === '圖片' ? '天空圖片' : '32 秒語音'}示範素材`)}>{postType === '圖片' ? <ImageIcon size={25} /> : <Mic size={25} />}<strong>{postType === '圖片' ? '使用日常天空示範圖片' : '使用晚安語音示範素材'}</strong><span>僅供畫面預覽</span></button>}<div className="publish-setting"><span><Users size={17} />誰可以看見</span><strong>所有會員<LockKeyhole size={14} /></strong></div><div className="publish-setting"><span><Clock3 size={17} />發布時間</span><strong>立即發布</strong></div><div className="publish-footer"><span><ShieldCheck size={14} />僅在本次展示中顯示</span><button className="button primary" disabled={!draft.trim()} onClick={() => { sendBroadcast({ text: draft.trim(), attachments: postType === '圖片' ? [{ kind: 'image', name: '今日天空' }] : postType === '語音' ? [{ kind: 'voice', name: '晚安語音', duration: 32 }] : [] }); notice('日常已加入會員聊天室，未發布至任何真實服務'); setStudioTab('overview'); }}><Send size={16} />發布這則日常</button></div></section><aside><div className="preview-label"><span />粉絲看到的樣子</div><div className="phone-preview"><div className="phone-notch" /><div className="preview-chat-header"><Avatar creator={c} /><div><strong>{c.name} {c.en}</strong><small>日常聊天室</small></div><MoreHorizontal size={18} /></div><div className="preview-body"><span className="preview-date">今天</span><div className="preview-author">{c.name}<span>日常分享</span></div><div className="preview-bubble">{postType === '圖片' && <div className="sky-photo preview-photo" />}{postType === '語音' && <Voice />}{draft || '你想分享的日常，會出現在這裡。'}</div><small>剛剛</small></div><div className="preview-compose">想說點什麼？<Send size={15} /></div></div></aside></div>}
      {studioTab !== 'inbox' && <p className="data-disclaimer">{offlineDemo ? '工作室資料為展示用，調整只在本次體驗生效。' : '聊天室、活動與會員方案的變更會儲存。訂閱與付款仍為展示。'}</p>}</div>;
  }

  function accessPrompt() {
    return <Empty title={user === undefined ? '正在確認身份…' : user ? '這個帳號沒有此頁的操作權限' : '請先登入'}
      detail={user ? '請使用獲授權的帳號。' : '工作室和管理中心需要對應的帳號。'}>
      {user === null && <button className="button primary" onClick={() => setLoginOpen(true)}>登入帳號</button>}
      <button className="button secondary" onClick={() => navigate('discover')}>回到探索</button>
    </Empty>;
  }

  function downloadCsv() {
    const csv = '\uFEFF創作者,會員等級數,起價,有效訂閱,狀態\n' + creators.map(c => [c.name, tiers[c.id].length, startingPrice(tiers[c.id]) ?? '', c.members, '經營中'].join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a'); link.href = url; link.download = '星海-虛構示範報表.csv'; link.click(); URL.revokeObjectURL(url); notice('已下載虛構示範資料');
  }
  function renderAdmin() {
    const sampleTransactions = names.map((name, i) => {
      const artist = creators[i % creators.length];
      const plans = initialTiers[artist.id];
      return { name, artist, plan: plans[i % plans.length] };
    }).filter(row => row.plan);
    const filtered = creators.filter(c => `${c.name}${c.en}`.toLowerCase().includes(adminQuery.toLowerCase()) && adminFilter !== '已暫停');
    return <div className="admin-page"><div className="page-intro with-action"><div><p className="eyebrow">STARSEA OPERATIONS</p><h1>好好照顧，每一份連結。</h1><p>創作者、訂閱與需要處理的事，都在這裡。</p></div><button className="button secondary" onClick={downloadCsv}><Download size={16} />下載示範報表</button></div><div className="stat-grid"><div className="stat-card"><div><span>經營中的創作者</span><Users size={19} /></div><strong>{creators.length}</strong><small>目前展示的創作者</small></div><div className="stat-card"><div><span>有效訂閱份數</span><CreditCard size={19} /></div><strong>{creators.reduce((total, c) => total + c.members, 0)}</strong><small>按創作者加總，未去重粉絲</small></div><div className="stat-card"><div><span>待處理檢舉</span><ShieldCheck size={19} /></div><strong>{resolved ? 0 : 1}</strong><small>{resolved ? '這次展示的事項已處理' : '請查看並確認內容'}</small></div></div><section className="surface admin-surface"><div className="tabs admin-tabs">{['創作者', '訂閱與付款', '檢舉處理'].map(t => <button key={t} className={adminTab === t ? 'active' : ''} onClick={() => setAdminTab(t)}>{t}{t === '檢舉處理' && !resolved && <span className="tab-count">1</span>}</button>)}</div>{adminTab === '創作者' && <><div className="table-toolbar"><div className="search-box"><Search size={16} /><input aria-label="搜尋管理端創作者" placeholder="搜尋創作者名稱" value={adminQuery} onChange={e => setAdminQuery(e.target.value)} /></div><GlassSelect label="篩選創作者狀態" compact value={adminFilter} options={['全部狀態', '經營中', '已暫停'].map(value => ({ value, label: value }))} onChange={setAdminFilter} /></div><div className="table-scroll"><table><thead><tr><th>創作者</th><th>訂閱方案</th><th>有效訂閱</th><th>示範交易額</th><th>狀態</th><th>操作</th></tr></thead><tbody>{filtered.map(c => <tr key={c.id}><td><div className="table-person"><Avatar creator={c} /><div><strong>{c.name}</strong><small>{c.en}</small></div></div></td><td>{tiers[c.id].length} 個會員等級 · {priceLabel(tiers[c.id])}</td><td>{c.members}</td><td>{initialTiers[c.id].length ? 'NT$' + money(Math.round(c.members * initialTiers[c.id].reduce((total, item) => total + item.price, 0) / initialTiers[c.id].length)) : '—'}</td><td><Pill tone="green">經營中</Pill></td><td><button className="text-button" onClick={() => viewCreator(c.id)}>查看 <ArrowUpRight size={14} /></button></td></tr>)}</tbody></table></div>{!filtered.length && <Empty title="沒有符合的創作者" detail="請調整名稱或狀態篩選。" />}</>}{adminTab === '訂閱與付款' && <><div className="table-toolbar"><h3>近期訂閱紀錄</h3><Pill>示範交易，不會實際扣款</Pill></div><div className="table-scroll"><table><thead><tr><th>訂閱編號</th><th>粉絲</th><th>創作者</th><th>金額</th><th>付款狀態</th><th>訂閱日期</th></tr></thead><tbody>{sampleTransactions.map(({name: n, artist, plan}, i) => <tr key={n}><td className="mono">SS-20261117-00{i + 1}</td><td>{n}</td><td>{artist.name}</td><td>NT${money(plan.price)}</td><td><Pill tone={i === 3 ? 'neutral' : 'green'}>{i === 3 ? '已退款' : '付款成功'}</Pill></td><td>2026/11/17</td></tr>)}</tbody></table></div></>}{adminTab === '檢舉處理' && <div className="report-area"><div className="report-card"><div><Pill tone={resolved ? 'green' : 'orange'}>{resolved ? '已處理' : '待處理'}</Pill><span className="subtle">檢舉 #R-001 · 今天 10:20</span></div><h3>不當回覆內容</h3><p>示範情境：會員回覆中包含重複騷擾訊息，需要由平台確認並處理。</p><div className="report-meta"><span>涉及創作者：{primary.name}</span><span>檢舉來源：創作者</span></div><button className={`button ${resolved ? 'secondary' : 'primary'}`} onClick={() => { setResolved(!resolved); notice(resolved ? '已重設為待處理展示狀態' : '已標記示範案件為處理完成'); }}>{resolved ? '重設展示狀態' : '標記已處理'}<Check size={16} /></button></div></div>}</section><p className="data-disclaimer">本頁所有帳號、訂閱、交易與檢舉均為虛構資料。報表也僅包含示範資料。</p></div>;
  }

  return <><a className="skip-link" href="#main-content">跳至主要內容</a>
    <div className={`app-shell ${page === 'chat' ? 'chat-shell' : ''}`} data-page={page}>
      <Atmosphere scene={page} />
      <header className="topbar">
        <button className="brand-button" aria-label="星海首頁" onClick={() => navigate('discover')}><Brand /></button>
        <nav className="main-nav" aria-label="主要導覽">
          {role === 'creator' ? ([['inbox', '日常聊天室', MessageCircle], ['publish', '發布日常', PenLine], ['overview', '工作室總覽', LayoutDashboard], ['settings', '經營設定', Settings2]] as const).map(([key, label, Icon]) => <button key={key} className={studioTab === key ? 'active' : ''} onClick={() => setStudioTab(key)}><Icon size={17} /><span>{label}</span>{offlineDemo && key === 'inbox' && <span className="nav-count">{inboxCount}</span>}</button>) : ([{ key: 'discover', label: '探索星光', Icon: Compass }, { key: 'rankings', label: '近期熱度', Icon: TrendingUp }, { key: 'chat', label: '我的聊天室', Icon: MessageCircle }, { key: 'memberships', label: '我的訂閱', Icon: Heart }] as const).map(n => <button key={n.key} className={(page === n.key || (page === 'profile' && n.key === 'discover')) ? 'active' : ''} onClick={() => navigate(n.key)}><n.Icon size={17} /><span>{n.label}</span>{offlineDemo && n.key === 'chat' && <span className="nav-count">{subscribed.length}</span>}</button>)}
        </nav>
        <div className="topbar-tools"><span className="demo-badge" title={offlineDemo ? '離線展示' : '聊天室、活動、公開資料與方案可儲存，訂閱與付款僅展示'}><i />{offlineDemo ? 'DEMO' : 'API · DEMO'}</span>{offlineDemo ? <GlassSelect label="切換展示角色" className="role-switch" compact value={role} options={[{ value: 'fan', label: '粉絲視角', description: '探索藝人，聊聊日常' }, { value: 'creator', label: '創作者視角', description: '分享、聊天與經營設定' }, { value: 'admin', label: '管理者視角', description: '查看平台營運與檢舉' }]} onChange={value => { if (value === 'creator') { setStudioTab('inbox'); navigate('studio'); } else navigate(value === 'admin' ? 'admin' : 'discover'); }} /> : <AccountTools user={user} go={next => { if (next === 'studio') openCreatorSettings('tiers'); navigate(next); }}
          onLogin={() => setLoginOpen(true)} onError={notice}/>}<button className="icon-button help-button" aria-label="展示導覽" onClick={() => setHelpOpen(true)}><HelpCircle size={18} /></button><button className="topbar-user" aria-label="個人與通知設定" onClick={() => setSettingsOpen(true)}>{user?.displayName[0] ?? 'S'}</button></div>
      </header>
      <div className="app-main"><main id="main-content" className={`main-content page-${page}`}>{page === 'discover' && renderDiscover()}{page === 'rankings' && <Rankings creators={creators} onOpen={viewCreator} onDiscover={() => navigate('discover')} />}{page === 'profile' && renderProfile()}{page === 'chat' && renderChat()}{page === 'memberships' && renderMemberships()}{page === 'studio' && (canEdit ? renderStudio() : accessPrompt())}
        {page === 'admin' && (offlineDemo ? renderAdmin() : canAdmin ? <AdminCenter demo={renderAdmin()}/> : accessPrompt())}</main>
      {page !== 'chat' && !(page === 'studio' && studioTab === 'inbox') && <footer className="app-footer"><Brand /><span>讓喜歡，不只發生在開台的時候。</span><button onClick={() => setHelpOpen(true)}>關於展示版 <ArrowUpRight size={14} /></button><small>© 2026 STARSEA</small></footer>}</div>
      <nav className="mobile-nav" aria-label="手機導覽">{role === 'creator' ? ([['inbox', '聊天', MessageCircle], ['publish', '發布', PenLine], ['overview', '總覽', LayoutDashboard], ['settings', '設定', Settings2]] as const).map(([key, label, Icon]) => <button key={key} className={studioTab === key ? 'active' : ''} onClick={() => setStudioTab(key)}><Icon size={21} /><span>{label}</span></button>) : ([['discover', '探索', Compass], ['rankings', '熱度', TrendingUp], ['chat', '聊天室', MessageCircle], ['memberships', '訂閱', Heart]] as const).map(([key, label, Icon]) => <button key={key} className={page === key || (page === 'profile' && key === 'discover') ? 'active' : ''} onClick={() => navigate(key)}><Icon size={21} /><span>{label}</span></button>)}</nav>
    </div>
    {subscribeModal && <Modal title={subscriptionStep === 'success' ? '你的星海，多了一道光。' : '開啟你們的小小日常'} onClose={() => setSubscribeModal(null)} className="subscription-modal">{subscriptionStep === 'confirm' ? <><div className="checkout-creator"><Avatar creator={findCreator(subscribeModal.creatorId)} size="large" /><div><h3>{findCreator(subscribeModal.creatorId).name} {findCreator(subscribeModal.creatorId).en}</h3><p>{subscribeModal.tier.name}</p></div><Pill>{memberPlans[subscribeModal.creatorId] ? '變更方案' : '每月訂閱'}</Pill></div><div className="checkout-amount"><span>每月訂閱金額</span><strong>NT${money(subscribeModal.tier.price)}<small>/ 月</small></strong></div><ul className="benefits">{subscribeModal.tier.benefits.map((benefit, i) => <li key={i}><Check size={16} />{benefit}</li>)}</ul><div className="demo-payment"><CreditCard size={22} /><div><strong>示範付款方式</strong><p>這是產品體驗，不會要求卡號或進行扣款。</p></div><ShieldCheck size={20} /></div><label className="checkbox-label"><input type="checkbox" checked={accepted} onChange={event => setAccepted(event.target.checked)} /><span>我已了解此為展示流程，以及訂閱內容與訊息分享方式。</span></label><button className="button primary full" disabled={!accepted} onClick={() => { setMemberPlans(items => ({ ...items, [subscribeModal.creatorId]: subscribeModal.tier })); setCancelled(items => items.filter(id => id !== subscribeModal.creatorId)); setSubscriptionStep('success'); }}>確認體驗訂閱<ArrowRight size={17} /></button><p className="checkout-fine">示範方案變更會立即顯示，不會實際扣款。</p></> : <div className="subscription-success"><div className="success-orbit"><Star size={36} /><span>✧</span></div><h3>很開心，在這裡遇見你。</h3><p>{findCreator(subscribeModal.creatorId).name} · {subscribeModal.tier.name}<br />NT${money(subscribeModal.tier.price)} / 月 · 示範訂閱已生效</p><button className="button primary full" onClick={() => { openChat(subscribeModal.creatorId); setSubscribeModal(null); }}>走進我們的聊天室<MessageCircle size={17} /></button><button className="text-button" onClick={() => setSubscribeModal(null)}>再逛逛星海</button></div>}</Modal>}

    {cancelModal && <Modal title="調整陪伴的步調" onClose={() => setCancelModal(null)}><div className="cancel-icon"><Heart size={27} /></div><p className="modal-description">要取消{findCreator(cancelModal).name}的自動續訂嗎？<br />你的會員權益仍會保留至 <strong>2026/12/01</strong>，歷史訂閱紀錄也會保留。</p><div className="modal-actions"><button className="button secondary" onClick={() => setCancelModal(null)}>繼續相伴</button><button className="button primary" onClick={() => { setCancelled([...cancelled, cancelModal]); setCancelModal(null); notice('已取消示範續訂，本期權益仍保留'); }}>確認取消續訂</button></div></Modal>}
    {loginOpen && <Modal title="登入星海" onClose={() => setLoginOpen(false)}><LoginForm/></Modal>}
    {helpOpen && <Modal title="歡迎來到星海的小小宇宙" onClose={() => setHelpOpen(false)}><p className="modal-description">{offlineDemo ? '這是一個可以點選體驗的產品展示。角色、內容與營運數字皆為虛構。' : '探索頁提供公開介紹與方案，登入後依帳號開放工作室或平台管理中心。'}</p><div className="tour-steps"><div><span>01</span><div><h3>遇見一位創作者</h3><p>探索個人頁，查看日常內容與訂閱方案。</p></div></div><div><span>02</span><div><h3>體驗訂閱與聊天室</h3><p>{offlineDemo ? '確認示範訂閱後，即可在聊天室輸入回覆。' : '使用粉絲帳號登入，即可進入獲授權的聊天室、完成任務與兌換福利。'}</p></div></div><div><span>03</span><div><h3>換個視角，看看另一端</h3><p>{offlineDemo ? '從右上方切換角色，體驗一對多聊天、禁忌詞與會員分級設定。' : '從右上方登入，創作者可發布會員方案，管理者可查看發布紀錄與開發日誌。'}</p></div></div></div><div className="demo-info"><ShieldCheck size={18} /><p>{offlineDemo ? '不會扣款、傳送訊息或保存帳號資料。語音僅展示播放動畫。重新整理即可重設體驗。' : '聊天室與活動點數會保留。訂閱、金流和實體寄送尚未開通。'}</p></div><button className="button primary full" onClick={() => setHelpOpen(false)}>開始收集喜歡 <Sparkles size={17} /></button></Modal>}
    {settingsOpen && <Modal title="我的星海" onClose={() => setSettingsOpen(false)}><div className="settings-user"><div className="user-avatar">S</div><div><h3>{user?.displayName ?? (offlineDemo ? '小星星' : '訪客')}</h3><p>今天也在收集喜歡</p></div><Pill>{user ? roleName[user.role] : offlineDemo ? '示範帳號' : '未登入'}</Pill></div><div className="setting-row"><div><strong>日常訊息提醒</strong><p>喜歡的人分享日常時，收到一點星光。</p></div><button className={`toggle ${notifications ? 'on' : ''}`} role="switch" aria-checked={notifications} aria-label="日常訊息提醒" onClick={() => setNotifications(!notifications)}><i /></button></div><p className="setting-fine">設定僅供畫面體驗，不會觸發實際通知。</p><button className="button secondary full" onClick={() => { setSettingsOpen(false); navigate('memberships'); }}>查看我的訂閱 <ArrowRight size={16} /></button></Modal>}
    {toast && <div className="toast" role="status"><CheckCircle2 size={19} /><span>{toast}</span><button aria-label="關閉提示" onClick={() => setToast('')}><X size={16} /></button></div>}
  </>;
}
