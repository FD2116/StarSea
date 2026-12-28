import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Image as ImageIcon, LockKeyhole, Mic, Send, Smile, X, Upload } from 'lucide-react';
import Voice from './Voice';
import type { MediaAttachment, MessagePayload } from './MessageContent';

type Props = {
  label: string;
  placeholder: string;
  sendLabel: string;
  hint: string;
  disabled?: boolean;
  className?: string;
  validate?: (message: MessagePayload) => string | undefined;
  onSend: (message: MessagePayload) => void;
};

export default function MessageComposer({ label, placeholder, sendLabel, hint, disabled = false, className = '', validate, onSend }: Props) {
  const [text, setText] = useState('');
  const [attachments, setAttachments] = useState<MediaAttachment[]>([]);
  const [imageMenu, setImageMenu] = useState(false);
  const [error, setError] = useState('');
  const input = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const imageControl = useRef<HTMLDivElement>(null);
  const hasImage = attachments.some(item => item.kind === 'image');
  const hasVoice = attachments.some(item => item.kind === 'voice');
  const canSend = !disabled && (text.trim().length > 0 || attachments.length > 0);

  useEffect(() => { const area = input.current; if (!area) return; area.style.height = 'auto'; area.style.height = `${Math.min(area.scrollHeight, 112)}px`; }, [text]);
  useEffect(() => {
    if (!imageMenu) return;
    const close = (event: PointerEvent) => { if (!imageControl.current?.contains(event.target as Node)) setImageMenu(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setImageMenu(false); };
    document.addEventListener('pointerdown', close); document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', escape); };
  }, [imageMenu]);

  const attach = (attachment: MediaAttachment) => { setAttachments(items => [...items.filter(item => item.kind !== attachment.kind), attachment]); setImageMenu(false); setError(''); input.current?.focus({ preventScroll: true }); };
  const chooseFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]; event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/') || file.size > 8 * 1024 * 1024) { setError('請選擇 8 MB 以下的圖片。'); return; }
    const reader = new FileReader(); reader.onload = () => attach({ kind: 'image', name: file.name, src: String(reader.result) });
    reader.onerror = () => setError('圖片無法讀取，請重新選擇。'); reader.readAsDataURL(file);
  };
  const submit = () => { if (!canSend) return; const payload = { text: text.trim(), attachments }; const issue = validate?.(payload); if (issue) { setError(issue); input.current?.focus({ preventScroll: true }); return; } onSend(payload); setText(''); setAttachments([]); setImageMenu(false); setError(''); input.current?.focus({ preventScroll: true }); };

  return <form className={`message-composer ${className}`} aria-label={label === '傳送給所有會員' ? '創作者訊息編輯器' : '聊天室訊息編輯器'} onSubmit={event => { event.preventDefault(); submit(); }}>
    <div className={`composer-surface ${disabled ? 'composer-disabled' : ''}`}>
    {attachments.length > 0 && <div className="composer-attachments" aria-label="待送出的附件">{attachments.map(attachment => <div className={`draft-attachment draft-${attachment.kind}`} key={attachment.kind}>
      {attachment.kind === 'image' ? <>{attachment.src ? <img src={attachment.src} alt="待送出的圖片預覽" /> : <div className="sky-photo" role="img" aria-label="待送出的天空示範圖片" />}<div><strong>{attachment.name}</strong><small>圖片 · 送出前可移除</small></div></> : <div className="draft-voice-body"><strong><Mic size={12} />語音訊息 <small>示範素材</small></strong><Voice duration={attachment.duration} /></div>}
      <button className="icon-button" type="button" aria-label={attachment.kind === 'image' ? '移除圖片附件' : '移除語音附件'} onClick={() => setAttachments(items => items.filter(item => item.kind !== attachment.kind))}><X size={14} /></button>
    </div>)}</div>}
    <div className="composer-write-row"><textarea ref={input} rows={1} aria-label={label} maxLength={500} placeholder={placeholder} value={text} disabled={disabled} onChange={event => { setText(event.target.value); if (error) setError(''); }} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); submit(); } }} /><button type="submit" className="composer-send button primary" aria-label={sendLabel} disabled={!canSend}><Send size={16} /><span>送出</span></button></div>
    <div className="composer-toolbar"><div className="composer-media-actions"><div className="image-control" ref={imageControl}><button type="button" className={`media-tool ${hasImage ? 'selected' : ''}`} disabled={disabled} aria-label="加入圖片回覆" aria-expanded={imageMenu} aria-haspopup="menu" onClick={() => setImageMenu(!imageMenu)}><ImageIcon size={16} /><span>圖片</span></button>{imageMenu && <div className="attachment-menu" role="menu"><button type="button" role="menuitem" onClick={() => attach({ kind: 'image', name: '日常天空 · 示範圖片' })}><ImageIcon size={15} />使用示範圖片</button><button type="button" role="menuitem" onClick={() => { setImageMenu(false); fileInput.current?.click(); }}><Upload size={15} />從裝置選擇</button></div>}</div><button type="button" className={`media-tool ${hasVoice ? 'selected' : ''}`} disabled={disabled} aria-label="加入語音回覆" onClick={() => attach({ kind: 'voice', name: '語音示範', duration: 12 })}><Mic size={16} /><span>語音</span></button><button type="button" className="media-tool emoji-tool" aria-label="插入表情" disabled={disabled} onClick={() => { setText(value => `${value} ☁️`.slice(0, 500)); input.current?.focus({ preventScroll: true }); }}><Smile size={16} /><span>表情</span></button></div><span className="composer-counter">{text.length}/500</span></div>
    </div>
    <input ref={fileInput} className="visually-hidden" type="file" accept="image/*" tabIndex={-1} aria-label="從裝置選擇圖片" onChange={chooseFile} />
    <div className="composer-bottom-note"><LockKeyhole size={10} /><span>{hint}</span></div>{error && <p className="composer-error" role="alert">{error}</p>}
  </form>;
}
