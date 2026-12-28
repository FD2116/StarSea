import Voice from './Voice';
import { Image as ImageIcon, Mic } from 'lucide-react';

export type MediaAttachment = { kind: 'image'; name: string; src?: string } | { kind: 'voice'; name: string; duration: number };
export type MessagePayload = { text: string; attachments: MediaAttachment[] };
export type BroadcastMessage = MessagePayload & { messageId: string; creatorId: import('./membership').CreatorId; time: string; createdAt: number };
export type InboxMessage = MessagePayload & { id: string; name: string; time: string; createdAt: number };

export default function MessageContent({ text, attachments = [] }: { text: string; attachments?: MediaAttachment[] }) {
  return <div className="rich-message-content">{text && <p>{text}</p>}{attachments.map((attachment, i) => <div className={`message-attachment ${attachment.kind === 'image' ? 'attachment-image' : 'sent-voice'}`} key={`${attachment.kind}-${i}`}>
    {attachment.kind === 'image' ? <>{attachment.src ? <img src={attachment.src} alt={attachment.name} className="sent-image" /> : <div className="sky-photo sent-image" role="img" aria-label="日常天空示範圖片" />}<span className="attachment-caption"><ImageIcon size={11} />{attachment.name}</span></> : <><span className="attachment-caption"><Mic size={12} />語音訊息 <small>示範</small></span><Voice duration={attachment.duration} /><small className="audio-note">播放動畫示意，無實際音訊</small></>}
  </div>)}</div>;
}
