import { useEffect, useRef, useState } from 'react';
import { ImagePlus, LockKeyhole, Mic, Radio, RotateCcw, Send, Square, X, ZoomIn } from 'lucide-react';
import { imageBytes, imageTypes, maxSeconds, type Attachment } from '../shared/media';
import type { RoomClient } from './useRoom';
import { useVoice } from './useVoice';
import './chat-media.css';

function usePreview(blob?: Blob) {
  const [url,setUrl] = useState('');
  useEffect(() => {
    if (!blob) { setUrl(''); return; }
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  },[blob]);
  return blob && url;
}

const clock = (s:number) => String(Math.floor(s/60)).padStart(2,'0') + ':' + String(s%60).padStart(2,'0');

export function ChatMedia({ artist, file, author }: { artist:string; file:Attachment; author:string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [failed,setFailed] = useState(false);
  const url = '/v1/rooms/' + artist + '/media/' + file.id;
  const fail = () => setFailed(true);
  if (failed) return <button className="media-retry" onClick={() => setFailed(false)}>
    <RotateCcw size={14}/>附件無法載入，按此重試</button>;
  if (file.kind === 'voice') return <div className="media-sound">
    <small><Mic size={13}/>語音 · {file.durationMs < 1000 ? '不到 1 秒' : clock(Math.floor(file.durationMs/1000))}</small>
    <audio aria-label={author+'的語音訊息'} controls preload="none" src={url} onError={fail}/>
  </div>;
  const alt = author+'分享的圖片';
  return <>
    <button type="button" className="media-photo" aria-label={'放大'+alt}
      style={{width:Math.min(file.width,360,file.width * 295 / file.height)}}
      onClick={() => dialog.current?.showModal()}>
      <img src={url} alt={alt} loading="lazy" width={file.width} height={file.height} onError={fail}/>
      <ZoomIn size={24}/>
    </button>
    <dialog className="media-viewer" ref={dialog} aria-label="圖片檢視" onClick={() => dialog.current?.close()}>
      <button aria-label="關閉圖片"><X/></button>
      <img src={url} alt={alt} loading="lazy"/>
    </dialog>
  </>;
}

type Draft = { clientId:string; text:string; photo?:File; voice?:Blob };
type Props = {
  act: RoomClient['act']; owner:boolean; sender:string; artist:string; publish:boolean; hidden:boolean;
  sent:(points:number) => void;
};

export function ChatComposer({ act, owner, sender, artist, publish, hidden, sent }: Props) {
  const [text,setText] = useState('');
  const [error,setError] = useState('');
  const [sending,setSending] = useState(false);
  const [photo,setPhoto] = useState<File>();
  const [voice,setVoice] = useState<Blob>();
  const retry = useRef<Draft>();
  const input = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const photoUrl = usePreview(photo);
  const voiceUrl = usePreview(voice);
  const { phase, seconds, start, stop, cancel } = useVoice(setVoice,setError);
  const busy = phase !== 'idle';
  const ready = !busy && !sending && !!(text.trim() || photo || voice);
  useEffect(() => { cancel(); },[hidden,publish,cancel]);

  function select(file?: File) {
    if (!file) return;
    if (!imageTypes.includes(file.type) || !file.size || file.size > imageBytes) {
      setError('請選擇 8 MiB 以內的 JPG、PNG 或 WebP 圖片。');
      return;
    }
    setError('');
    setPhoto(file);
  }
  async function submit() {
    if (!ready) return;
    setSending(true);
    setError('');
    const body = text.trim();
    const prior = retry.current;
    if (!prior || prior.text !== body || prior.photo !== photo || prior.voice !== voice) {
      retry.current = { clientId:crypto.randomUUID(), text:body, photo, voice };
    }
    const { clientId } = retry.current!;
    try {
      const form = new FormData();
      form.append('clientId',clientId);
      form.append('text',body);
      if (photo) form.append('image',photo,'photo');
      if (voice) form.append('voice',voice,'voice.wav');
      const result = await act('/messages',photo || voice ? form : { clientId, text:body });
      retry.current = undefined;
      setText('');
      setPhoto(undefined);
      setVoice(undefined);
      sent(result.points ?? 0);
    } catch (err) { setError((err as Error).message); }
    finally { setSending(false); input.current?.focus(); }
  }

  return <form className="live-compose" onSubmit={e => { e.preventDefault(); void submit(); }}>
    <input ref={picker} type="file" hidden aria-label="選擇聊天圖片" accept={imageTypes.join(',')}
      onChange={e => { select(e.target.files?.[0]); e.target.value=''; }}/>
    {(photoUrl || voiceUrl || busy) && <section className="media-drafts" aria-label="待送出的附件">
      {photoUrl && <div className="media-draft-photo"><img src={photoUrl} alt="待傳圖片預覽"
        onError={() => {setPhoto(undefined);setError('無法讀取圖片，請重新選擇。');}}/>
        <button type="button" disabled={sending} aria-label="移除圖片" onClick={() => {setPhoto(undefined);setError('');}}><X size={16}/></button>
      </div>}
      {voiceUrl && <div className="media-draft-sound">
        <audio src={voiceUrl} controls aria-label="試聽錄音" preload="metadata"/>
        <button type="button" disabled={sending} aria-label="移除錄音" onClick={() => {setVoice(undefined);setError('');}}><X size={17}/></button>
      </div>}
      {busy && <div className="media-recording">
        <small role="status">{phase==='requesting' ? '請允許使用麥克風' : phase==='encoding' ? '處理錄音中…' : '錄音中'}</small>
        {phase==='recording' && <><time>{clock(seconds)} / {clock(maxSeconds)}</time>
          <button type="button" onClick={stop} aria-label="停止錄音"><Square size={12} fill="currentColor"/>停止</button></>}
        <button type="button" onClick={cancel} aria-label="取消錄音"><X size={16}/></button>
      </div>}
    </section>}
    <div className="media-line">
      <div className="media-tools">
        <button type="button" aria-label={photo?'更換圖片':'加入圖片'} title="JPG、PNG 或 WebP，最多 8 MiB"
          disabled={sending || busy} onClick={() => picker.current?.click()}><ImagePlus size={21}/></button>
        <button type="button" aria-label="開始錄音" title={voice?'移除舊錄音後可重新錄製':'語音最長 60 秒，可先試聽'}
          disabled={sending || busy || !!voice} onClick={() => void start()}><Mic size={21}/></button>
      </div>
      <textarea aria-label={owner?'傳送給所有會員':'回覆創作者'} maxLength={500} rows={publish?5:2}
        placeholder={owner?'給所有會員的訊息…':'想對'+artist+'說點什麼？'} value={text} readOnly={sending}
        ref={input} onChange={e => {setText(e.target.value);setError('');}}
        onKeyDown={e => {if(e.key==='Enter' && !e.shiftKey && !e.nativeEvent.isComposing){e.preventDefault();void submit();}}}/>
      <button className="button primary" aria-label={owner?'送出給所有會員':'送出留言'} disabled={!ready}>
        <Send size={16}/><span>{sending?'送出中':publish?'發布':'送出'}</span></button>
    </div>
    {error && <p className="live-alert" role="alert">{error}</p>}
    <div className="live-hint"><span>{owner?<Radio size={13}/>:<LockKeyhole size={13}/>}
      {owner?'文字與附件將廣播給所有會員':sender+' · 只有你和創作者可見'}</span><span>{text.length} / 500</span></div>
  </form>;
}
