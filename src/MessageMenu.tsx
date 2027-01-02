import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bookmark, BookmarkMinus, Copy, Download, Ellipsis, Trash2, Undo2, X } from 'lucide-react';
import type { Message, MessageAction } from '../shared/community';
import type { RoomClient } from './useRoom';

type Props = {
  item: Message; artist:string; saved:boolean; act:RoomClient['act']; notice:(text:string)=>void;
};

async function clipboardPng(url:string) {
  const response = await fetch(url,{cache:'no-store'});
  if (!response.ok) throw new Error('圖片已無法讀取。');
  const image = await createImageBitmap(await response.blob());
  const canvas = document.createElement('canvas');
  canvas.width=image.width;
  canvas.height=image.height;
  canvas.getContext('2d')!.drawImage(image,0,0);
  image.close();
  return new Promise<Blob>((resolve,reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(),'image/png'));
}

export default function MessageMenu({ item, artist, saved, act, notice }:Props) {
  const modal = useRef<HTMLDialogElement>(null);
  const [confirm,setConfirm] = useState<'recall'|'hide'>();
  const [pending,setPending] = useState(false);
  const [error,setError] = useState('');
  const url = (id:string) => '/v1/rooms/'+artist+'/media/'+id;
  const photo = item.attachments.find(f => f.kind==='image');
  async function copy(image=false) {
    try {
      if (image && photo) await navigator.clipboard.write([new ClipboardItem({'image/png':clipboardPng(url(photo.id))})]);
      else await navigator.clipboard.writeText(item.text);
      modal.current?.close();
      notice(image?'圖片已複製。':'訊息已複製。');
    } catch { setError(image?'無法複製圖片，可改用下載。':'無法複製，請確認瀏覽器允許使用剪貼簿。'); }
  }

  async function update(action:MessageAction['action']) {
    if (pending) return;
    setPending(true);
    try {
      await act('/message-actions',{action,messageId:item.id});
      modal.current?.close();
      notice({recall:'已收回訊息。',hide:'已從我的聊天室刪除。',save:'已加入收藏。',unsave:'已取消收藏。'}[action]);
    } catch (error) {setError((error as Error).message);}
    finally {setPending(false);}
  }

  return <>
    <button className="message-more" aria-label="訊息操作" aria-haspopup="dialog"
      onClick={() => {setError('');setConfirm(undefined);modal.current?.showModal();}}><Ellipsis size={17}/></button>
    {createPortal(<dialog className="message-menu" ref={modal} aria-label="管理訊息">
      <header><h3>{confirm==='hide'?'只從我的聊天室刪除？':confirm==='recall'?'收回這則訊息？':'訊息操作'}</h3>
        <button aria-label="關閉訊息操作" onClick={() => modal.current?.close()}><X size={18}/></button>
      </header>
      {confirm ? <>
        <p>{confirm==='hide'?'只會從你自己的紀錄和收藏中刪除，對方仍可查看。刪除後無法還原。':
          (item.broadcast?'所有收到廣播的粉絲':'你和藝人')+'將無法再讀取原文或附件。已下載的檔案無法收回。'}</p>
        <div className="message-confirm">
          <button disabled={pending} onClick={() => setConfirm(undefined)}>取消</button>
          <button className="menu-danger" disabled={pending} onClick={() => void update(confirm)}>
            {confirm==='hide'?'確認刪除':'確認收回'}</button>
        </div>
      </> : <div className="message-options">
        {!!item.text && <button onClick={() => void copy()}><Copy/>複製文字</button>}
        {photo && typeof ClipboardItem !== 'undefined' && <button onClick={() => void copy(true)}><Copy/>複製圖片</button>}
        {item.attachments.map(file => <a key={file.id} href={url(file.id)}
          download={'StarSea-'+file.id+(file.kind==='image'?'.webp':'.wav')} onClick={() => modal.current?.close()}>
          <Download/>{file.kind==='image'?'下載圖片':'下載語音'}</a>)}
        {!item.recalled && <button disabled={pending} onClick={() => void update(saved?'unsave':'save')}>
          {saved?<BookmarkMinus/>:<Bookmark/>}{saved?'取消收藏':'收藏訊息'}</button>}
        {item.mine && !item.recalled && <button onClick={() => setConfirm('recall')}><Undo2/>收回訊息</button>}
        <button className="menu-danger" onClick={() => setConfirm('hide')}><Trash2/>只為我刪除</button>
      </div>}
      {error && <p className="live-alert" role="alert">{error}</p>}
    </dialog>,document.body)}
  </>;
}
