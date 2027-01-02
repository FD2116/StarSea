import { useState } from 'react';
import { ArrowRight, Check, ChevronLeft, ChevronRight, ShieldCheck, Star } from 'lucide-react';
import { money, type MembershipTier } from './membership';

type Props = { tiers: MembershipTier[]; selectedId: string; memberTierId?: string; onSelect: (id: string) => void; onJoin: (tier: MembershipTier) => void; onOpenChat: () => void };
export default function MembershipBook({ tiers, selectedId, memberTierId, onSelect, onJoin, onOpenChat }: Props) {
  const [direction, setDirection] = useState('next');
  if (!tiers.length) return <section className="membership-book" aria-label="會員分級方案"><p>這位藝人目前暫停新訂閱。</p></section>;
  const index = Math.max(0, tiers.findIndex(tier => tier.id === selectedId));
  const selected = tiers[index];
  const choose = (next: number) => { if (next < 0 || next >= tiers.length || next === index) return; setDirection(next > index ? 'next' : 'previous'); onSelect(tiers[next].id); };
  return <section className="membership-book" aria-label="會員分級方案">
    <div className="book-header"><span>MEMBERSHIP / 會員分級</span><span>{String(index + 1).padStart(2, '0')}<i> / {String(tiers.length).padStart(2, '0')}</i></span></div>
    <div className="book-stack"><div className="book-sheet" key={selected.id} data-direction={direction} aria-live="polite"><div className="book-tier-kicker"><span className="plan-icon"><Star size={22} /></span><span>LEVEL {String(index + 1).padStart(2, '0')}</span>{memberTierId === selected.id && <span className="book-member-badge">目前方案</span>}</div><h3>{selected.name}</h3><div className="plan-price"><small>NT$</small>{money(selected.price)}<span>/ 月</span></div><p className="book-description">{selected.description}</p>{selected.allowImages !== undefined && <p className="book-chat-access">粉絲可傳送 · 文字{selected.allowImages && '、圖片'}{selected.allowVoice && '、語音'}</p>}<div className="book-benefits-title">這一份陪伴，包含</div><ul className="benefits">{selected.benefits.map((benefit, i) => <li key={i}><Check size={15} />{benefit}</li>)}</ul></div></div>
    <div className="book-navigation"><button className="icon-button" aria-label="上一個會員等級" disabled={index === 0} onClick={() => choose(index - 1)}><ChevronLeft size={19} /></button><div className="book-dots" aria-label="選擇會員等級">{tiers.map((tier, i) => <button key={tier.id} className={i === index ? 'active' : ''} aria-label={`查看${tier.name}方案`} aria-pressed={i === index} onClick={() => choose(i)}><span /></button>)}</div><button className="icon-button" aria-label="下一個會員等級" disabled={index === tiers.length - 1} onClick={() => choose(index + 1)}><ChevronRight size={19} /></button></div>
    <p className="book-navigation-hint">左右翻閱，找到適合你的陪伴</p><button className="button primary full" onClick={() => memberTierId === selected.id ? onOpenChat() : onJoin(selected)}>{memberTierId === selected.id ? '進入我的聊天室' : memberTierId ? '變更為此方案' : '加入這份日常'}<ArrowRight size={17} /></button><div className="plan-fine"><ShieldCheck size={13} />每月訂閱，可隨時取消續訂</div><div className="plan-promise"><strong>關於我們的相處方式</strong><p>創作者的日常訊息會同步給會員；你的留言只給創作者看見。不同等級的內容以各方案說明為準。</p></div>
  </section>;
}
