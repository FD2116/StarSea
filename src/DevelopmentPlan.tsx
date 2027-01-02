import { Download, Heart, Mic2, ShieldCheck } from 'lucide-react';
import type { Overview } from '../shared/workspace';
import { exportRows, states } from './FeatureInventory';

export default function DevelopmentPlan({ data }: { data:Overview }) {
  const { inventory,priorities,deferred } = data;
  const work = inventory.filter(item => item.status !== 'live');
  const demo = work.filter(item => item.status === 'demo').length;
  const source = (name:string) => work.find(item => item.name === name)!;
  const badge = (name:string) => {
    const { status } = source(name);
    return <span key={name} className={'inv-'+status}>{states[status]} · {name}</span>;
  };
  function download() {
    exportRows('星海-開發順序.csv',[
      ['建議順序','開發項目','對應盤點與狀態','排序原因或目前限制','粉絲影響','藝人影響','管理者影響','驗收目標'],
      ...priorities.map((p,i) => [String(i+1),p.name,p.sources.map(name => name+'（'+states[source(name).status]+'）').join('、'),
        p.why,p.fan,p.creator,p.admin,p.done]),
      ...deferred.map(name => ['暫緩',name,states[source(name).status],source(name).check,'','','','']),
    ]);
  }
  return <section className="inventory dev-plan" aria-label="待開發功能與建議順序">
    <div className="surface inventory-panel">
      <header><div><p className="eyebrow">API DEMO · 產品規劃</p>
        <h2>開發順序</h2>
        <p>共 {work.length} 項待完成，其中 <span className="inv-demo">{demo} 項僅展示</span>、<span className="inv-pending">{work.length-demo} 項尚未開放</span>。
          金流與訂閱相關的 {deferred.length} 項先暫緩。</p></div>
        <button className="button secondary" onClick={download}><Download size={16}/>匯出開發順序 CSV</button>
      </header>
      <p className="plan-note">以下是建議，尚未排定上線日期。檢舉與案件處理一起做，原本合列的離線通知拆到第 4 步。</p>
    </div>
    <ol>
      {priorities.map((p,i) => <li key={p.name}>
        <details className="surface inventory-panel" open={i===0}>
          <summary>
            <span className="plan-order">{String(i+1).padStart(2,'0')}</span>
            <div><h3>{p.name}</h3><div className="plan-sources">{p.sources.map(badge)}</div></div>
          </summary>
          <p>{p.why}</p>
          <div className="plan-roles">
            <div><h4><Heart size={16}/>粉絲</h4><p>{p.fan}</p></div>
            <div><h4><Mic2 size={16}/>藝人</h4><p>{p.creator}</p></div>
            <div><h4><ShieldCheck size={16}/>管理者</h4><p>{p.admin}</p></div>
          </div>
          <p className="plan-check"><strong>驗收目標</strong>{p.done}</p>
        </details>
      </li>)}
    </ol>
    <div className="surface inventory-panel plan-hold">
      <h3>暫緩 · 金流與訂閱</h3>
      <p>粉絲維持測試資格，藝人仍可設定方案及聊天室權限。管理者看到的示範交易不計入實際收入。</p>
      {deferred.map(name => <div key={name}>{badge(name)}<p>{source(name).check}</p></div>)}
    </div>
  </section>;
}
