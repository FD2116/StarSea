import { useState, type FormEvent } from 'react';
import { CalendarCheck, Camera, Check, Gift, MessageCircle, Sparkles, Ticket, Trophy, Users } from 'lucide-react';
import type { Room } from '../shared/community';
import { dateLabel, type RoomClient } from './useRoom';

type Props = {
  room: Room;
  name: string;
  act: RoomClient['act'];
  chat: () => void;
  notice: (text: string) => void;
};

function NewCampaign({ onSave, busy }: { onSave: (input: object) => void; busy: boolean }) {
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const perks = [1,2].map(i => ({
      label: String(form.get('label'+i)).trim(), cost: Number(form.get('cost'+i)), stock: Number(form.get('stock'+i)),
    }));
    onSave({ title: form.get('title'), checkIn: Number(form.get('checkIn')), firstMessage: Number(form.get('firstMessage')), perks });
  };
  return <form className="club-new" onSubmit={submit}>
    <h2>開一場新活動</h2><p>發布後立即開放。粉絲之前累積的點數仍可使用。</p>
    <label>活動名稱<input name="title" required maxLength={50} placeholder="例如，春日見面會"/></label>
    <div className="club-fields">
      <label>每日簽到點數<input name="checkIn" type="number" min="1" max="1000" defaultValue={10} required/></label>
      <label>首次留言點數<input name="firstMessage" type="number" min="1" max="1000" defaultValue={20} required/></label>
    </div>
    {[1,2].map(i => <div className="club-fields" key={i}>
      <label>福利 {i}<input name={'label'+i} maxLength={50} defaultValue={i===1?'親簽拍立得':'限定活動入場券'} required/></label>
      <label>兌換點數<input name={'cost'+i} type="number" min="1" max="100000" defaultValue={i===1?30:20} required/></label>
      <label>名額<input name={'stock'+i} type="number" min="1" max="10000" defaultValue={10} required/></label>
    </div>)}
    <button className="button primary" disabled={busy}>發布活動</button>
  </form>;
}

export default function Activities({ room, name, act, chat, notice }: Props) {
  const { campaign: c, wallet, stats, receipts } = room;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState('');
  const save = async (path: string, input: object, message: string) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await act(path,input);
      notice(path === '/check-in' ? result.points ? '簽到成功，獲得 ' + result.points + ' 點。' : '今天已簽到。' : message);
      setPending('');
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  };
  const confirm = (key: string, label: string, action: string, onConfirm: () => void, disabled = false) =>
    pending === key ? <div className="club-confirm">
      <button className="button secondary" onClick={() => setPending('')}>取消</button>
      <button disabled={busy} className="button primary" onClick={onConfirm}>{action}</button>
    </div> : <button className="button secondary" disabled={disabled || busy} onClick={() => setPending(key)}>{label}</button>;

  return <div className="club">
    <header className="club-cover">
      <div><small><Sparkles size={14}/> {name} · {wallet ? '我的專屬活動' : '活動管理'}</small>
        <h2>{c?.title ?? '目前沒有進行中的活動'}</h2>
        <p>{c ? dateLabel(c.startedAt) + ' 開始 · 開放中' : '活動結束後仍可查看過去的兌換紀錄。'}</p>
      </div>
      {wallet && <div className="club-balance"><small>可用點數</small><strong>{wallet.balance} <span>點</span></strong></div>}
      {stats && c && confirm('close','結束活動','確認結束',() => save('/close',{campaignId:c.id},'已停止累點與兌換，既有兌換仍可核銷。'))}
    </header>
    {error && <p className="live-alert" role="alert">{error}</p>}
    {stats && <div className="club-stats">
      {([['聊天室人數',stats.fans,Users],['粉絲留言',stats.messages,MessageCircle],['活動參與',stats.participants,Trophy],
        ['活動發點',stats.credits,Sparkles],['活動兌換',stats.claimed,Gift]] as const).map(([label,count,Icon]) =>
        <div key={label}><Icon size={16}/><strong>{count}</strong><span>{label}</span></div>)}
    </div>}
    {!c && stats && <NewCampaign busy={busy} onSave={input => save('/campaigns',input,'新活動已發布。')}/>}
    {c && <>
      <div className="club-heading"><h3>會員任務</h3><small>台灣時間 · 每天 00:00 換日</small></div>
      <div className="club-grid">
        <article><CalendarCheck/><div><strong>每日簽到</strong><p>每天一次 · +{c.checkIn} 點</p></div>
          {wallet && <button className="button secondary" disabled={busy || wallet.checkedIn}
            onClick={() => save('/check-in',{campaignId:c.id},'')}>{wallet.checkedIn ? '今日已簽到' : '簽到'}</button>}</article>
        <article><MessageCircle/><div><strong>活動首次留言</strong><p>每場一次 · +{c.firstMessage} 點</p></div>
          {wallet && <button className="button secondary" onClick={chat}>{wallet.chatted ? '已完成' : '去留言'}</button>}</article>
      </div>
      <div className="club-heading"><h3>活動福利</h3><small>每項限兌一次 · 點數限本藝人使用</small></div>
      <div className="club-grid">
        {c.perks.map((perk,i) => <article className="club-perk" key={perk.id}>
          <span className="club-token">{i===0 ? <Camera size={24}/> : <Ticket size={24}/>}</span>
          <div><strong>{perk.label}</strong><p>{perk.cost} 點 · 剩 {perk.left} / {perk.stock} 份</p></div>
          {wallet && confirm(perk.id,perk.claimed?'已兌換':!perk.left?'已兌完':wallet.balance<perk.cost?
            '還差 '+(perk.cost-wallet.balance)+' 點':'兌換'+perk.label,'確認扣 '+perk.cost+' 點',
          () => save('/redeem',{perkId:perk.id},'已記入我的兌換，請在領取時出示兌換編號。'),
          perk.claimed || !perk.left || wallet.balance<perk.cost)}
        </article>)}
      </div>
      <p className="club-note">本機驗收活動，暫不寄送實物或發行正式票券。結束活動會停止累點與兌換，餘額保留到下次。</p>
    </>}
    <div className="club-heading"><h3>{wallet ? '我的兌換' : '福利核銷'}</h3><small>{receipts.filter(item => !item.fulfilled).length} 筆待領取</small></div>
    {!receipts.length && <p className="club-note">目前還沒有兌換紀錄。</p>}
    {receipts.map(item => <div className="club-row" key={item.id}>
      <div><strong>{item.label}</strong><p>{item.name} · {dateLabel(item.time)} · {item.amount} 點</p>
        <code>#{item.id.slice(0,8).toUpperCase()}</code></div>
      {item.fulfilled ? <small><Check size={14}/> 已核銷 {dateLabel(item.fulfilled)}</small> : wallet ? <small>待領取</small> :
        confirm(item.id,'核銷','確認已領取',() => save('/fulfill',{redemptionId:item.id},'已核銷。'))}
    </div>)}
    {wallet && <><div className="club-heading"><h3>點數明細</h3><small>最近 30 筆</small></div>
      {!wallet.entries.length && <p className="club-note">完成上方任務，累積第一筆點數。</p>}
      {wallet.entries.map(entry => <div className="club-row" key={entry.id}><div><strong>{entry.label}</strong><p>{dateLabel(entry.time)}</p></div>
        <b>{entry.amount>0?'+':''}{entry.amount} 點</b></div>)}</>}
  </div>;
}
