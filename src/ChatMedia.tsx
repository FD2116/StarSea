import { useEffect, useRef, useState } from 'react';
import { ImagePlus, LockKeyhole, Mic, Radio, RotateCcw, Send, Square, X, ZoomIn } from 'lucide-react';
import { imageBytes, imageTypes, maxSeconds, type Attachment } from '../shared/media';
import type { RoomClient } from './useRoom';
import { useVoice, type VoiceClip } from './useVoice';
import type { ChatAccess } from '../shared/community';
import VoicePlayer, { clock, Wave } from './VoicePlayer';
import './chat-media.css';
import './chat-controls.css';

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

export function ChatMedia({ artist, file, author }: { artist:string; file:Attachment; author:string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [failed,setFailed] = useState(false);
  const url = '/v1/rooms/' + artist + '/media/' + file.id;
  const fail = () => setFailed(true);
  if (failed) return <button className="media-retry" onClick={() => setFailed(false)}>
    <RotateCcw size={14}/>附件無法載入，按此重試</button>;
  if (file.kind === 'voice') return <div className="media-sound">
    <VoicePlayer label={author+'的語音訊息'} url={url} durationMs={file.durationMs} peaks={file.peaks}/>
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
  access: ChatAccess;
  act: RoomClient['act']; owner:boolean; sender:string; artist:string; publish:boolean; hidden:boolean;
  sent:(points:number) => void;
};

export function ChatComposer({ act, owner, sender, artist, publish, hidden, sent, access }: Props) {
  const [text,setText] = useState('');
  const [error,setError] = useState('');
  const [sending,setSending] = useState(false);
  const [photo,setPhoto] = useState<File>();
  const [clip,setClip] = useState<VoiceClip>();
  const [test,setTest] = useState<VoiceClip>();
  const voice = clip?.file;
  const retry = useRef<Draft>();
  const input = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const photoUrl = usePreview(photo);
  const voiceUrl = usePreview(test?.file ?? voice);
  const { phase, seconds, levels, testing, start, stop, cancel } = useVoice((value,local) => {
    if (local) setTest(value);
    else setClip(value);
  },setError);
  const busy = phase !== 'idle';
  const denied = (!!photo && !access.images) || (!!voice && !access.voice);
  const ready = !busy && !sending && !test && !denied && !!(text.trim() || photo || voice);
  const heard = levels.slice(-22).some(value => value >= 7);
  useEffect(() => {
    cancel(); setTest(undefined);
    document.querySelectorAll<HTMLAudioElement>('.voice-player audio').forEach(el => el.pause());
  },[hidden,publish,cancel]);
  useEffect(() => { if (!access.voice && !testing) cancel(); },[access.voice,cancel,testing]);

  function select(file?: File) {
    if (!file || !access.images) return;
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
      setClip(undefined);
      sent(result.points ?? 0);
    } catch (err) { setError((err as Error).message); }
    finally { setSending(false); input.current?.focus(); }
  }

  return <form className="live-compose" onSubmit={e => { e.preventDefault(); void submit(); }}>
    <input ref={picker} type="file" hidden aria-label="選擇聊天圖片" accept={imageTypes.join(',')} disabled={!access.images || sending}
      onChange={e => { select(e.target.files?.[0]); e.target.value=''; }}/>
    {(photoUrl || voiceUrl || busy) && <section className="media-drafts" aria-label="待送出的附件">
      {photoUrl && <div className="media-draft-photo"><img src={photoUrl} alt="待傳圖片預覽"
        onError={() => {setPhoto(undefined);setError('無法讀取圖片，請重新選擇。');}}/>
        <button type="button" disabled={sending} aria-label="移除圖片" onClick={() => {setPhoto(undefined);setError('');}}><X size={16}/></button>
      </div>}
      {voiceUrl && (test || clip) && <div className="media-draft-sound">
        <div className="draft-player">
          <small>{test?'麥克風測試 · 只供本機試聽，不會傳送':'錄音完成 · 先試聽再送出'}</small>
          <VoicePlayer key={voiceUrl} label={test?'麥克風測試音檔':'試聽錄音'} url={voiceUrl}
            durationMs={(test ?? clip)!.durationMs} peaks={(test ?? clip)!.peaks}/>
        </div>
        <button type="button" disabled={sending} aria-label={test?'結束測試':'移除錄音'}
          onClick={() => {setClip(undefined);setTest(undefined);setError('');}}><X size={17}/></button>
      </div>}
      {busy && <div className="media-recording">
        <small role="status">{phase==='requesting' ? '請允許使用麥克風' : phase==='encoding' ? '處理錄音中…' :
          (testing?'測試':'錄音')+(heard?' · 有收音':seconds>=2?' · 音量偏低，請靠近麥克風':' · 請說話')}</small>
        {phase==='recording' && <><Wave levels={levels}/><time>{clock(seconds)} / {clock(testing?5:maxSeconds)}</time>
          <button type="button" onClick={stop} aria-label="停止錄音"><Square size={12} fill="currentColor"/>停止</button></>}
        <button type="button" onClick={cancel} aria-label="取消錄音"><X size={16}/></button>
      </div>}
    </section>}
    <div className="media-line">
      <div className="media-tools">
        <button type="button" aria-label={photo?'更換圖片':'加入圖片'} title="JPG、PNG 或 WebP，最多 8 MiB"
          disabled={sending || busy || !access.images} onClick={() => picker.current?.click()}><ImagePlus size={21}/></button>
        <button type="button" aria-label="開始錄音" title={!access.voice?'目前等級未開放語音':voice?'移除舊錄音後可重新錄製':'語音最長 60 秒，可先試聽'}
          disabled={sending || busy || !!voice || !!test || !access.voice} onClick={() => void start()}><Mic size={21}/></button>
      </div>
      <textarea aria-label={owner?'傳送給所有會員':'回覆創作者'} maxLength={500} rows={publish?5:2}
        placeholder={owner?'給所有會員的訊息…':'想對'+artist+'說點什麼？'} value={text} readOnly={sending}
        ref={input} onChange={e => {setText(e.target.value);setError('');}}
        onKeyDown={e => {if(e.key==='Enter' && !e.shiftKey && !e.nativeEvent.isComposing){e.preventDefault();void submit();}}}/>
      <button className="button primary" aria-label={owner?'送出給所有會員':'送出留言'} disabled={!ready}>
        <Send size={16}/><span>{sending?'送出中':publish?'發布':'送出'}</span></button>
    </div>
    {error && <p className="live-alert" role="alert">{error}</p>}
    {denied && <p className="live-alert" role="alert">方案權限已更新，請移除未開放的附件再送出。</p>}
    {!owner && <div className="chat-grant">
      {access.tier ? '第 '+access.level+' 級 · '+access.tier : '未配置方案'}
      <span>可傳文字{access.images && '、圖片'}{access.voice && '、語音'}</span>
    </div>}
    <div className="live-hint"><span>{owner?<Radio size={13}/>:<LockKeyhole size={13}/>}
      {owner?'廣播給所有會員':sender+' · 只有你和創作者可見'}</span>
    <button type="button" className="mic-check" title="錄製 5 秒測試音檔，僅供本機試聽" disabled={busy || sending || !!voice || !!test}
      onClick={() => void start(true)}>測試麥克風</button><span>{text.length} / 500</span></div>
  </form>;
}
