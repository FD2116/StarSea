import { useRef, useState, type DragEvent } from 'react';
import { ArrowDown, ArrowUp, Camera, Eye, GripVertical, Plus, Trash2, Undo2, X } from 'lucide-react';
import { SkyOptions, skyClass, widthClass } from './Starlight';
import { boardLimit, type Appearance, type Block } from '../shared/board';
import { imageBytes, imageTypes } from '../shared/media';
import type { Workspace } from '../shared/workspace';
import { portraitStyle, type Creator } from './discoveryData';
import { ArtistHero, BoardContent, CreatorBoard, modules } from './CreatorBoard';

export type ProfileDraft = {
  name:string; nameEn:string; title:string; intro:string; appearance:Appearance; board:Block[]; avatar?:string|null;
};
type Kind = Block['kind'];
function makeBlock(kind:Kind):Block {
  switch (kind) {
    case 'intro': return {kind,wide:true};
    case 'stream': return {kind,wide:false,title:'',url:'',when:''};
    case 'preferences': return {kind,wide:false,title:'我的喜好',text:''};
    case 'note': return {kind,wide:false,title:'給你的話',text:''};
    case 'countdown': return {kind,wide:false,title:'下一次見面',at:''};
    case 'question': return {kind,wide:false,title:'',answer:''};
    case 'color': return {kind,wide:false,title:'我的應援色',hex:'#bca3ff'};
    case 'link': return {kind,wide:false,title:'',url:''};
  }
}

async function squareAvatar(file:File) {
  if (!imageTypes.includes(file.type) || !file.size || file.size>imageBytes) throw new Error();
  const bitmap = await createImageBitmap(file);
  try {
    const {width,height} = bitmap;
    if (width*height>24_000_000) throw new Error();
    const side = Math.min(width,height);
    const canvas = document.createElement('canvas');
    canvas.width=canvas.height=512;
    canvas.getContext('2d')!.drawImage(bitmap,(width-side)/2,(height-side)/2,side,side,0,0,512,512);
    return canvas.toDataURL('image/webp',0.92);
  } finally { bitmap.close(); }
}

type Props = {
  original:Creator; fallback:Workspace['defaultPortrait']; draft:ProfileDraft;
  change:(patch:Partial<ProfileDraft>)=>void; processing:(value:boolean)=>void;
};
export default function BoardEditor({ original,fallback,draft,change,processing }:Props) {
  const { appearance, board, avatar, intro, name, nameEn, title } = draft;
  const artist = {...original, appearance, name, en:nameEn, title, intro, board,
    ...(avatar===null ? fallback : avatar ? {portraitUrl:avatar,portraitX:null} : {})};
  const [focus,select] = useState(0);
  const [error,setError] = useState('');
  const [target,setTarget] = useState<number>();
  const [undo,setUndo] = useState<Block[]>();
  const active = board[focus];
  const picker = useRef<HTMLInputElement>(null);
  const preview = useRef<HTMLDialogElement>(null);
  const inspector = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  function edit(index:number) {
    select(index);
    if (window.matchMedia('(max-width:960px)').matches) {
      requestAnimationFrame(()=>inspector.current?.scrollIntoView({block:'center'}));
    }
  }
  const drag = useRef<Kind|number>();
  const full = board.length>=boardLimit;
  async function choose(file?:File) {
    if (!file) return;
    setError('');
    processing(true);
    try { change({avatar:await squareAvatar(file)}); }
    catch { setError('請選擇 8 MiB、2,400 萬畫素以內的 JPG、PNG 或 WebP 圖片。'); }
    finally { processing(false); }
  }
  function place(source:Kind|number, index:number) {
    const next = board.slice();
    if (typeof source==='string') {
      if (full || (source==='intro' && board.some(item=>item.kind==='intro'))) return;
      next.splice(index,0,makeBlock(source));
    } else {
      if (!next[source]) return;
      const [moving] = next.splice(source,1);
      next.splice(index,0,moving);
    }
    change({board:next});
    edit(Math.min(index,next.length-1));
    setUndo(undefined);
  }
  function start(e:DragEvent,source:Kind|number) {
    drag.current=source;
    e.dataTransfer.setData('text/plain',typeof source==='string'?modules[source].label:'移動模組');
    e.dataTransfer.effectAllowed=typeof source==='string'?'copy':'move';
  }
  function end() { drag.current=undefined;setTarget(undefined); }
  const drop = (index:number) => ({
    onDragOver:(e:DragEvent) => {
      if (drag.current===undefined) return;
      e.preventDefault();e.stopPropagation();setTarget(index);
    },
    onDrop:(e:DragEvent) => {
      e.preventDefault();e.stopPropagation();
      if (drag.current!==undefined) place(drag.current,index);
      end();
    },
  });
  function patch(fields:Partial<Block>) {
    change({board:board.map((item,i) => i===focus ? {...item,...fields} as Block : item)});
    setUndo(undefined);
  }
  function remove() {
    setUndo(board);
    change({board:board.filter((_,i)=>i!==focus)});
    select(Math.max(0,focus-1));
  }

  return <div className={'board-editor '+skyClass(artist)}>
    <div className="surface public-fields artist-fields">
      <div className="artist-photo">
        <div className="portrait" style={portraitStyle(artist)} role="img" aria-label="頭像預覽"/>
        <input hidden type="file" accept={imageTypes.join(',')} ref={picker} aria-label="選擇藝人頭像"
          onChange={e => {void choose(e.target.files?.[0]);e.target.value='';}}/>
        <div><button type="button" className="button secondary" onClick={()=>picker.current?.click()}><Camera size={16}/>更換頭像</button>
          <small>置中裁切為正方形 · 最多 8 MiB</small>
          {artist.portraitUrl!==fallback.portraitUrl &&
            <button className="text-button" onClick={()=>{change({avatar:null});setError('');}}>還原預設頭像</button>}
        </div>
      </div>
      <div className="artist-names">
        <label>藝人名稱<input maxLength={32} value={name} onChange={e=>change({name:e.target.value})}/></label>
        <label>英文名或別名<input maxLength={32} value={nameEn} onChange={e=>change({nameEn:e.target.value})}/></label>
        <label>公開標題<input maxLength={80} value={title} onChange={e=>change({title:e.target.value})}/></label>
      </div>
      {error && <p role="alert">{error}</p>}
    </div>
    <section className="style-lab" aria-label="藝人頁外觀">
      <div className="sky-sample"><ArtistHero artist={artist}/></div>
      <SkyOptions value={appearance} change={value=>change({appearance:value})}/>
    </section>
    <header className="board-heading"><div><h2>我的拼貼板 <small>{board.length} / {boardLimit}</small></h2>
      <p>拖曳或點選模組加入，選取卡片編輯。發布後所有訪客都看得到，喜好只填想公開的內容。</p></div>
      <button type="button" className="button secondary" onClick={()=>preview.current?.showModal()}><Eye size={16}/>預覽草稿</button>
    </header>
    <div className="board-palette" role="group" aria-label="加入模組">
      {(Object.keys(modules) as Kind[]).map(kind => {
        const {label,Icon} = modules[kind];
        const disabled=full || (kind==='intro' && board.some(item=>item.kind==='intro'));
        return <button key={kind} aria-label={'加入'+label} type="button" disabled={disabled} draggable={!disabled}
          onDragStart={e=>start(e,kind)} onDragEnd={end} onClick={()=>place(kind,board.length)}>
          <Icon size={16}/>{label}<Plus size={13}/></button>;
      })}
    </div>
    <div className="board-workspace">
      <div ref={canvas} className="creator-board board-canvas" aria-label="拼貼板編排區" {...drop(board.length)}>
        {board.map((item,i) => <article key={i} className={widthClass(item)+' '+(target===i?'board-target':'')}
          data-selected={i===focus} draggable onDragStart={e=>start(e,i)} onDragEnd={end} {...drop(i)}>
          <BoardContent item={item} intro={intro} edit/>
          <button type="button" aria-pressed={i===focus} aria-label={'編輯第'+(i+1)+'個模組'} onClick={()=>edit(i)}><GripVertical size={18}/></button>
        </article>)}
        {!full && <div className={'board-slot board-wide '+(target===board.length?'board-target':'')} {...drop(board.length)}>
          <Plus size={18}/>把模組拖到這裡，或點上方按鈕
        </div>}
      </div>
      <aside ref={inspector} className="surface public-fields board-inspector">
        {active ? <>
          <h3>編輯第 {focus+1} 塊 · {modules[active.kind].label}</h3>
          <button type="button" className="text-button board-return"
            onClick={()=>canvas.current?.querySelector('[data-selected=true]')?.scrollIntoView({block:'center'})}>回到選取的卡片</button>
          <div className="board-tools">
            <button aria-label="往前移動" title="往前移動" disabled={!focus} onClick={()=>place(focus,focus-1)}><ArrowUp size={17}/></button>
            <button aria-label="往後移動" title="往後移動" disabled={focus===board.length-1} onClick={()=>place(focus,focus+1)}><ArrowDown size={17}/></button>
            <button aria-label="移除模組" title="移除模組" onClick={remove}><Trash2 size={16}/></button>
          </div>
          <small>桌機卡片寬度 · 手機會排成單欄</small>
          <div className="width-tools" role="group" aria-label="桌機卡片寬度">
            {(['third','half','two-thirds','wide'] as const).map((width,i)=>
              <button type="button" key={width} aria-pressed={widthClass(active)==='board-'+width}
                onClick={()=>patch({wide:width==='wide',span:width==='third'||width==='two-thirds'?width:undefined})}>
                {['1/3','1/2','2/3','全寬'][i]}</button>)}
          </div>
          {active.kind==='intro' ?
            <label>自我介紹<textarea aria-label="自我介紹" rows={6} value={intro} maxLength={800} onChange={e=>change({intro:e.target.value})}/></label> :
            <label>{active.kind==='question'?'問答題目':'模組標題'}<input maxLength={48} value={active.title} onChange={e=>patch({title:e.target.value})}/></label>}
          {active.kind==='countdown' && <label>活動時間（台灣）<input type="datetime-local" value={active.at} onChange={e=>patch({at:e.target.value})}/></label>}
          {active.kind==='question' && <label>回答內容<textarea aria-label="回答內容" rows={4} maxLength={500} value={active.answer} placeholder="點開卡片就能看見的回答" onChange={e=>patch({answer:e.target.value})}/></label>}
          {active.kind==='color' && <label>選擇應援色<input type="color" value={active.hex} onChange={e=>patch({hex:e.target.value})}/></label>}
          {active.kind==='stream' && <label>直播時間（選填）<input placeholder="週五 20:00（台灣時間）" maxLength={60} value={active.when} onChange={e=>patch({when:e.target.value})}/></label>}
          {'url' in active && <label>連結網址<input type="url" value={active.url} maxLength={600} placeholder="https://" onChange={e=>patch({url:e.target.value})}/></label>}
          {'text' in active && <label>{active.kind==='note'?'筆記內容':'偏好標籤'}<textarea aria-label={active.kind==='note'?'筆記內容':'偏好標籤'} rows={4} value={active.text} maxLength={500}
            placeholder={active.kind==='preferences'?'例如 雜談、翻唱、推理遊戲':'寫幾句想分享的話'} onChange={e=>patch({text:e.target.value})}/></label>}
          {active.kind==='intro' && <small>移除自介後，訪客看不到這段文字。加回模組即可再次顯示。</small>}
        </> : <p>加入第一個模組，開始編排你的藝人頁。</p>}
        {undo && <button className="text-button" onClick={()=>{change({board:undo});setUndo(undefined);}}><Undo2 size={15}/>復原移除</button>}
      </aside>
    </div>
    <dialog ref={preview} className={'board-preview '+skyClass(artist)} aria-label="藝人頁草稿">
      <header><strong>藝人頁預覽 · 尚未發布</strong><button aria-label="關閉預覽" onClick={()=>preview.current?.close()}><X size={20}/></button></header>
      <ArtistHero artist={artist}/><CreatorBoard board={board} intro={intro}/>
    </dialog>
  </div>;
}
