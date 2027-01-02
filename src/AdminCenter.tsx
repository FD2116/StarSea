import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Activity, ArrowUpRight, BookOpen, Coins, GitBranch, Layers3, RefreshCw, Users, UserRoundCheck } from 'lucide-react';
import type { Overview } from '../shared/workspace';
import { api, roleName } from './Account';
import FeatureInventory from './FeatureInventory';
import DevelopmentPlan from './DevelopmentPlan';

const tabs = ['公開目錄', '功能盤點', '開發順序', '活動數據', '發布紀錄', '開發日誌', '營運示範'] as const;
const repo = 'https://github.com/FD2116/StarSea';
const timestamp = new Intl.DateTimeFormat('zh-TW', {
  timeZone: 'Asia/Taipei', month: '2-digit', day: '2-digit', year: 'numeric',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
});

export default function AdminCenter({ demo }: { demo: ReactNode }) {
  const [data, setData] = useState<Overview>();
  const [tab, setTab] = useState<typeof tabs[number]>('公開目錄');
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [updated, setUpdated] = useState('');
  const refresh = () => setReload(n => n + 1);
  const navigation = useRef<HTMLDivElement>(null);
  const openTab = (item: typeof tabs[number]) => {
    setTab(item);
    if (item !== '營運示範') refresh();
    if (window.matchMedia('(max-width: 760px)').matches) {
      navigation.current?.scrollIntoView({ block: 'start' });
    }
  };
  useEffect(() => {
    let active = true;
    setError('');
    setUpdated('');
    api<Overview>('admin/overview').then(result => {
      if (active) { setData(result); setUpdated(timestamp.format(new Date())); }
    }).catch(err => {
      if (active) { setData(undefined); setError(err instanceof TypeError ? '目前無法取得數據。' : err.message); }
    });
    return () => { active = false; };
  }, [reload]);

  if (!data) return <div className="workspace-message" role="status">{error || '正在整理平台資料…'}
    {error && <button className="button secondary" onClick={refresh}>重新嘗試</button>}</div>;

  const stats = [
    { title: '公開創作者', value: data.creators.length, detail: '對外開放的個人頁', Icon: Users },
    { title: '在售方案', value: data.creators.reduce((sum, c) => sum + c.prices.length, 0), detail: '已下架的方案不計入', Icon: Layers3 },
    { title: '可登入帳號', value: data.accounts.reduce((sum, item) => sum + item.count, 0),
      detail: data.accounts.map(r => roleName[r.role] + ' ' + r.count).join(' · '), Icon: UserRoundCheck },
    { title: '實際營收', value: '待串接', detail: '尚未處理訂閱和收款', Icon: Coins },
  ];
  return <div className="admin-page operations">
    <header className="ops-heading"><div>
      <p className="eyebrow">STARSEA / OPERATIONS</p><h1>平台管理中心</h1>
      <p>本機資料庫 · {updated ? '台灣時間 ' + updated : '更新中…'}</p>
    </div><button className="button secondary" disabled={!updated} onClick={refresh}><RefreshCw size={15}/>更新數據</button></header>
    <div className="ops-stats">{stats.map(({ title, value, detail, Icon }) =>
      <section className="surface" key={title}><div><span>{title}</span><Icon size={18}/></div>
        <strong>{value}</strong><p>{detail}</p></section>)}</div>

    <div className="ops-tabs" role="group" aria-label="管理中心功能" ref={navigation}>{tabs.map(item =>
      <button key={item} aria-pressed={tab === item} onClick={() => openTab(item)}>
        {item}{item === '發布紀錄' && <span>{data.publications}</span>}</button>)}</div>

    {tab === '公開目錄' && <div className="ops-grid">
      <section className="surface ops-panel">
        <h2>公開目錄</h2><p>每一級都是粉絲在藝人頁看到的月費，單位為新台幣。</p>
        {data.creators.map(creator => <div key={creator.id} className="ops-artist"><strong>{creator.name}</strong>
          <div>{creator.prices.length ? creator.prices.map((price, index) => <span key={index}>NT${price.toLocaleString('zh-TW')}</span>) : '已暫停'}</div></div>)}
      </section>
      <aside className="surface ops-panel ops-highlight">
        <p className="eyebrow"><BookOpen size={15}/> 最新開發進度</p>
        <h2>{data.releases[0].title}</h2><p>{data.releases[0].business}</p>
        <button className="text-button" onClick={() => openTab('開發日誌')}>看這次改了什麼 <ArrowUpRight size={15}/></button>
      </aside>
    </div>}
    {tab === '功能盤點' && <FeatureInventory items={data.inventory} onPlan={() => openTab('開發順序')}/>}
    {tab === '開發順序' && <DevelopmentPlan data={data}/>}
    {tab === '活動數據' && <section className="surface ops-panel ops-community">
      <h2>聊天室與會員活動</h2>
      <p>參與人數、發點與兌換只計算進行中的活動。粉絲留言和待核銷數量包含歷次活動，不顯示私人內容。</p>
      {data.community.map(item => <div key={item.id} className="ops-artist">
        <strong>{item.name} · {item.campaign ?? '目前沒有活動'}</strong>
        <div><span>粉絲留言 {item.messages} 則</span><span>參與 {item.participants} 人</span>
          <span>發放 {item.credits} 點</span><span>兌換 {item.claimed} 筆</span><span>待核銷 {item.pending} 筆</span></div>
      </div>)}
    </section>}
    {tab === '發布紀錄' && <section className="surface ops-panel">
      <h2>創作者發布紀錄</h2><p>顯示最近 30 筆成功發布的內容。時間以台灣時間顯示。</p>
      {!data.recent.length && <p className="ops-empty">還沒有發布紀錄。創作者儲存第一筆修改後，這裡就會顯示帳號、時間和改動內容。</p>}
      {data.recent.map(entry => <article key={entry.id} className="ops-entry"><Activity size={18}/><div>
        <h3>{entry.creator || '已停止公開的創作者'} <small>@{entry.actor}</small></h3>
        {entry.changes.map((change, index) => <p key={index}>{change}</p>)}</div>
        <time dateTime={entry.time}>{timestamp.format(new Date(entry.time))}</time></article>)}
    </section>}
    {tab === '開發日誌' && <div className="ops-journal">
      <p>這裡記錄這個版本包含哪些功能。分支是改版時獨立工作的地方，是否已合併可到 GitHub 查看。</p>
      {data.releases.map(item => <article className="surface ops-panel" key={item.branch}>
        <div className="ops-release"><time>{item.date}</time><a target="_blank" rel="noreferrer"
          href={repo + (item.commit ? '/commit/' + item.commit : '/commits/' + item.branch)}>
          <GitBranch size={14}/>{item.branch}<ArrowUpRight size={14}/></a></div>
        <h2>{item.title}</h2>
        <div className="ops-impact"><div><h3>對經營有什麼影響</h3><p>{item.business}</p></div>
          <div><h3>系統改了什麼</h3><p>{item.system}</p></div></div>
        <div className="ops-check"><strong>怎麼驗收</strong><p>{item.steps}</p></div>
      </article>)}
    </div>}
    {tab === '營運示範' && <div className="ops-demo"><p>以下訂閱、交易額、檢舉與 CSV 為展示範例。金流尚未接通，不能用於營收報告。</p>{demo}</div>}
  </div>;
}
