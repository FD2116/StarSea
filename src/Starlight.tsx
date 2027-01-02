import { useEffect, useState } from 'react';
import { Check, Copy, ChevronDown, Sparkle } from 'lucide-react';
import type { Appearance, Block } from '../shared/board';
import type { Creator } from './discoveryData';
import './starlight.css';

const palettes = [
  ['auto','跟隨藝人'], ['lilac','紫月'], ['sage','極光'], ['peach','晚霞'], ['blue','深海'],
] as const;
export function skyClass({theme,appearance}:Creator) {
  const {palette,frame,glass} = appearance;
  return 'starlight sky-'+(palette==='auto'?theme:palette)+' frame-'+frame+' glass-'+glass;
}
export function widthClass(item:Block) {
  return 'board-'+(item.wide?'wide':item.span ?? 'half');
}

export function SkyOptions({value,change}:{value:Appearance;change:(value:Appearance)=>void}) {
  return <div className="sky-options">
    <div role="group" aria-label="星空色調"><h3>星空色調</h3>
      {palettes.map(([palette,name])=><button type="button" key={palette} className={'sky-'+palette}
        aria-pressed={value.palette===palette} onClick={()=>change({...value,palette})}><i/>{name}</button>)}
    </div>
    <div role="group" aria-label="肖像版型"><h3>肖像版型</h3>
      {(['orbit','cover'] as const).map(frame=><button type="button" key={frame}
        aria-pressed={value.frame===frame} onClick={()=>change({...value,frame})}>{frame==='orbit'?'星環頭像':'全景封面'}</button>)}
    </div>
    <div role="group" aria-label="玻璃質感"><h3>玻璃質感</h3>
      {(['frost','clear'] as const).map(glass=><button type="button" key={glass}
        aria-pressed={value.glass===glass} onClick={()=>change({...value,glass})}>{glass==='frost'?'霧面':'透亮'}</button>)}
    </div>
  </div>;
}

export function StarMap() {
  return <svg className="star-map" viewBox="0 0 240 120" fill="none" aria-hidden="true">
    <path d="M8 90L62 73 88 24 120 68 169 82 222 35M88 24L169 82" stroke="currentColor" strokeWidth=".8" opacity=".55"/>
    {[[8,90],[62,73],[88,24],[120,68],[169,82],[222,35]].map(([x,y],i)=>
      <g key={x} transform={'translate('+x+','+y+')'} fill="currentColor">
        <circle r={i%2?2:3}/>
        {i%2===0 && <circle r="7" stroke="currentColor" fill="none" opacity=".5"/>}
        {(i===2 || i===5) && <path d="M0 -17Q1 -1 13 0Q1 1 0 17Q-1 1 -13 0Q-1 -1 0 -17"/>}
      </g>)}
  </svg>;
}

export function Stars() {
  return <div className="sky-stars" aria-hidden="true">
    {[['4%','7%',14],['42%','25%',9],['62%','11%',17],['95%','38%',12],['50%','83%',22],['12%','89%',8],['90%','88%',16]].map(([left,top,size],i)=>
      <Sparkle key={i} fill="currentColor" strokeWidth={1} size={size} style={{left,top,animationDelay:-i*0.85+'s'}}/>)}
  </div>;
}

export function Countdown({at}:{at:string}) {
  const [now,setNow] = useState(Date.now);
  const target = Date.parse(at+':00+08:00');
  const running = Number.isFinite(target) && target>now;
  useEffect(()=>{
    setNow(Date.now());
    if (!running) return;
    const timer=window.setInterval(()=>setNow(Date.now()),1000);
    return ()=>window.clearInterval(timer);
  },[target,running]);
  if (!Number.isFinite(target)) return <small>請設定活動時間</small>;
  const left=Math.max(0,Math.ceil((target-now)/1000));
  const digits=[Math.floor(left/86400),Math.floor(left/3600)%24,Math.floor(left/60)%60,left%60];
  return <>
    {running ? <div className="sky-clock" role="timer" aria-live="off">
      {digits.map((value,i)=><span key={i}><b>{String(value).padStart(2,'0')}</b>{['天','時','分','秒'][i]}</span>)}
    </div> : <p>已到活動時間</p>}
    <time dateTime={at+':00+08:00'}>{at.replaceAll('-','/').replace('T',' ')} · 台灣時間</time>
  </>;
}

export function SupportColor({hex,edit}:{hex:string;edit:boolean}) {
  const [state,setState]=useState<'copy'|'ok'|'error'>('copy');
  useEffect(()=>{
    if (state==='copy') return;
    const timer=window.setTimeout(()=>setState('copy'),2500);
    return ()=>window.clearTimeout(timer);
  },[state]);
  async function copy() {
    try { await navigator.clipboard.writeText(hex.toUpperCase()); setState('ok'); }
    catch { setState('error'); }
  }
  return <div className="sky-color">
    <i style={{background:hex,color:hex}}/><code>{hex.toUpperCase()}</code>
    {!edit && <button aria-label="複製應援色" type="button" onClick={()=>void copy()}>
      {state==='ok'?<Check size={16}/>:<Copy size={16}/>}</button>}
    <span role="status">{state==='ok'?'已複製':state==='error'?'請選取色碼手動複製':''}</span>
  </div>;
}

export function Answer({answer,edit}:{answer:string;edit:boolean}) {
  if (edit) return <p>{answer || '請填寫回答'}</p>;
  return <details><summary><span>查看回答</span><span>收合回答</span><ChevronDown size={16}/></summary><p>{answer}</p></details>;
}
