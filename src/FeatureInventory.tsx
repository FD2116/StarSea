import { useState } from 'react';
import { ChevronDown, Download, Search } from 'lucide-react';
import type { Feature } from '../shared/workspace';
import './inventory.css';

const roles = { all:'全部角色', fan:'粉絲', creator:'藝人', admin:'管理者' };
export const states = { all:'全部狀態', live:'可實測', demo:'僅展示', pending:'尚未開放' };
const roleKeys = ['all','fan','creator','admin'] as const;
const statusKeys = ['all','live','demo','pending'] as const;

function exportInventory(items: Feature[]) {
  const rows = [['角色','大分類','功能','API Demo 狀態','操作位置','驗收方式或限制','可改善項目'],
    ...items.map(item => [roles[item.role],item.group,item.name,states[item.status],item.path,item.check,item.next])];
  exportRows('星海-API-Demo-功能盤點.csv',rows);
}

export function exportRows(filename:string, rows:string[][]) {
  const data = rows.map(row => row.map(cell => '"' + cell.replaceAll('"','""') + '"').join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['\uFEFF',data],{type:'text/csv;charset=utf-8'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url),1000);
}

export default function FeatureInventory({ items,onPlan }: { items:Feature[]; onPlan:()=>void }) {
  const [role,setRole] = useState<keyof typeof roles>('all');
  const [status,setStatus] = useState<keyof typeof states>('all');
  const [group,setGroup] = useState('');
  const [search,setSearch] = useState('');
  const [expand,setExpand] = useState(false);
  const scope = items.filter(item => role==='all' || item.role===role);
  const term = search.trim().toLowerCase();
  const matches = scope.filter(item => (!group || item.group===group) &&
    [item.name,item.group,item.path,item.check,item.next].some(value => value.toLowerCase().includes(term)));
  const result = matches.filter(item => status==='all' || item.status===status);
  const sections = new Map<string,Feature[]>();
  for (const item of result) {
    const key = item.role + '/' + item.group;
    if (!sections.has(key)) sections.set(key,[]);
    sections.get(key)!.push(item);
  }
  function reset() {
    setRole('all'); setGroup(''); setStatus('all'); setSearch('');
  }

  return <section className="inventory" aria-label="API Demo 功能盤點">
    <div className="surface inventory-panel">
      <header><div><p className="eyebrow">API DEMO</p>
        <h2>功能盤點</h2><p>可實測項目已能在本機操作，僅展示項目使用模擬資料或暫存狀態。</p>
        <button className="text-button" onClick={onPlan}>查看待開發項目的順序與三方影響 →</button></div>
        <button className="button secondary" onClick={() => exportInventory(result)} disabled={!result.length}>
          <Download size={16}/>匯出篩選結果 CSV</button></header>
      <div className="inventory-roles" role="group" aria-label="按角色篩選">
        {roleKeys.map(key => {
          const list = items.filter(item => key==='all' || item.role===key);
          return <button key={key} aria-label={roles[key]} aria-pressed={role===key} onClick={() => {setRole(key);setGroup('');}}>
            <strong>{roles[key]}<b>{list.length} 項</b></strong>
            <span>{statusKeys.slice(1).map(state => <small key={state} className={'inv-'+state}>
              {states[state]} {list.filter(item => item.status===state).length}</small>)}</span>
          </button>;
        })}
      </div>
      <div className="inventory-search">
        <div><Search size={17}/><input type="search" placeholder="搜尋功能或驗收步驟，例如語音、核銷"
          aria-label="搜尋功能盤點" value={search} onChange={e => setSearch(e.target.value)}/></div>
        <select aria-label="功能大分類" value={group} onChange={e => setGroup(e.target.value)}>
          <option value="">全部大分類</option>
          {[...new Set(scope.map(item => item.group))].map(name => <option key={name}>{name}</option>)}
        </select>
      </div>
      <div className="inventory-filters" role="group" aria-label="按完成狀態篩選">
        {statusKeys.map(key => <button key={key} aria-label={states[key]} aria-pressed={status===key}
          onClick={() => setStatus(key)}>{states[key]} <b>{matches.filter(item => key==='all' || item.status===key).length}</b></button>)}
        <button className="inventory-clear" onClick={reset}>清除篩選</button>
      </div>
    </div>
    <div className="inventory-meta"><strong aria-live="polite">符合 {result.length} / {items.length} 項</strong>
      <button onClick={() => setExpand(!expand)} disabled={!result.length}>{expand?'收合驗收細節':'展開驗收細節'}</button></div>
    {!result.length && <div className="surface inventory-panel"><p>沒有符合的功能，請清除篩選，或換個關鍵字。</p></div>}
    {[...sections].map(([key,entries]) => <article className="surface inventory-group" key={key}>
      <h3><span>{roles[entries[0].role]}</span>{entries[0].group}<small>{entries.length} 項</small></h3>
      {entries.map(item => <details key={item.name+expand} open={expand}>
        <summary><span className={'inv-'+item.status}>{states[item.status]}</span><strong>{item.name}</strong>
          <small>{item.path}</small><ChevronDown size={16}/></summary>
        <div className="inventory-detail">
          <div><h4>{item.status==='pending'?'目前限制':'如何驗收'}</h4><p>{item.check}</p></div>
          <div><h4>可改善項目</h4><p>{item.next}</p></div>
        </div>
      </details>)}
    </article>)}
    <p className="inventory-note">各角色的數字按功能項目計算，並非整體開發完成率。清單隨版本維護，不包含會員資料與聊天內容。</p>
  </section>;
}
