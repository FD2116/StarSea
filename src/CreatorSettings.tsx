import { useState, type ReactNode } from 'react';
import { ArrowUpRight, Check, LayoutGrid, Plus, ShieldCheck, Star, Trash2, X } from 'lucide-react';
import { money, normalizeTerm, type MembershipTier, type ModerationRules } from './membership';

type Props = { creatorName: string; section: 'moderation' | 'tiers' | 'board'; board?: ReactNode; onSection: (section: 'moderation' | 'tiers' | 'board') => void; rules: ModerationRules; tiers: MembershipTier[]; onRules: (rules: ModerationRules) => void; profile?: ReactNode; saving?: boolean; onReload?: () => void; onTiers: (tiers: MembershipTier[]) => void | Promise<void>; onPreview: () => void; onNotice: (message: string) => void };
export default function CreatorSettings({ creatorName, section, board, onSection, rules, tiers, onRules, onTiers, onPreview, onNotice, profile, saving, onReload }: Props) {
  const [word, setWord] = useState('');
  const [wordError, setWordError] = useState('');
  const [drafts, setDrafts] = useState(() => tiers.map(tier => ({ ...tier, price: String(tier.price), benefits: tier.benefits.join('\n') })));
  const [tierError, setTierError] = useState('');
  const addWord = () => {
    const value = word.trim();
    if (!value) return;
    if (rules.words.some(item => normalizeTerm(item) === normalizeTerm(value))) { setWordError('這個詞已經在清單裡。'); return; }
    onRules({ ...rules, words: [...rules.words, value] }); setWord(''); setWordError('');
  };
  const update = (id: string, field: 'name' | 'price' | 'description' | 'benefits', value: string) => { setDrafts(items => items.map(item => item.id === id ? { ...item, [field]: value } : item)); setTierError(''); };
  function changeMedia(id:string, field:'allowImages'|'allowVoice', value:boolean) {
    setDrafts(items => items.map(item => item.id===id ? {...item,[field]:value} : item));
    setTierError('');
  }
  const saveTiers = async () => {
    setTierError('');
    if (!drafts.length) { setTierError('請至少新增一個會員等級。'); return; }
    const names = drafts.map(item => item.name.trim());
    if (drafts.some(item => !item.name.trim() || !item.price.trim() || !Number.isInteger(Number(item.price)) || Number(item.price) < 1 || Number(item.price) > 99999 || !item.description.trim() || !item.benefits.trim())) { setTierError('請填寫名稱、簡介與權益，月費需為 1–99,999 元的整數。'); return; }
    if (new Set(names.map(normalizeTerm)).size !== names.length) { setTierError('請為各會員等級使用不同的名稱。'); return; }
    try {
      await onTiers(drafts.map(item => ({ ...item, name: item.name.trim(), price: Number(item.price), description: item.description.trim(), benefits: item.benefits.split('\n').map(line => line.trim()).filter(Boolean) })));
      if (!profile) onNotice('會員分級已更新，可到藝人頁翻閱展示。');
    } catch (error) {
      setTierError((error as Error).message);
    }
  };
  return <section className="creator-settings"><div className="settings-section-tabs tabs" aria-label="創作者設定分類"><button className={section === 'moderation' ? 'active' : ''} onClick={() => onSection('moderation')}><ShieldCheck size={16} />聊天禁忌詞</button><button className={section === 'tiers' ? 'active' : ''} onClick={() => onSection('tiers')}><Star size={16} />會員分級</button>
      {board && <button className={section==='board'?'active':''} onClick={()=>onSection('board')}><LayoutGrid size={16}/>藝人拼貼板</button>}
    </div>
    {section === 'moderation' ? <div className="moderation-layout"><section className="surface moderation-editor"><div className="section-heading"><div><h2>讓聊天，保有舒服的界線。</h2><p>設定不想在{creatorName}的聊天室出現的詞語。</p></div><ShieldCheck size={22} /></div><div className="moderation-toggle-row"><div><strong>啟用禁忌詞保護</strong><p>粉絲送出含禁忌詞的文字時，提示修改。</p></div><button className={`toggle ${rules.enabled ? 'on' : ''}`} role="switch" aria-checked={rules.enabled} aria-label="啟用禁忌詞保護" onClick={() => onRules({ ...rules, enabled: !rules.enabled })}><i /></button></div><form className="blocked-term-form" onSubmit={event => { event.preventDefault(); addWord(); }}><label className="field-label" htmlFor="blocked-term">新增禁忌詞</label><div><input id="blocked-term" maxLength={40} value={word} onChange={event => { setWord(event.target.value); setWordError(''); }} placeholder="輸入詞語或不想討論的話題" /><button className="button secondary" disabled={!word.trim()}><Plus size={15} />新增</button></div>{wordError && <p className="composer-error" role="alert">{wordError}</p>}</form><div className="blocked-words-heading"><strong>我的禁忌詞</strong><span>{rules.words.length} 個詞語</span></div><div className="blocked-words">{rules.words.length ? rules.words.map(term => <span className="blocked-term" key={term}>{term}<button className="icon-button" aria-label={`移除禁忌詞${term}`} onClick={() => onRules({ ...rules, words: rules.words.filter(item => item !== term) })}><X size={13} /></button></span>) : <p className="muted">尚未新增禁忌詞，從一個詞開始設定。</p>}</div><p className="settings-save-note"><Check size={13} />{profile ? "自動儲存並套用到新留言" : "調整立即套用於本次展示"}</p></section><aside className="surface moderation-explainer"><span className="eyebrow">YOUR CHAT, YOUR BOUNDARIES</span><h3>你可以自己決定<br />聊天的界線。</h3><p>髒話、不舒服的稱呼，或暫時不想討論的話題，都可以加入清單。</p><div><strong>粉絲會看到</strong><p className="moderation-example">這則訊息包含聊天室限制的詞語，請修改後再傳送。</p></div><p>{profile ? '清單僅你能查看，儲存後由伺服器檢查新留言，過去的訊息不受影響。' : '不向粉絲公開你的禁忌詞清單。既有留言若符合新設定，會在創作者端隱藏內容。'}</p><small>比對文字時忽略大小寫、全半形及空白。</small></aside></div> : <>{section==='board' ? board : <>{profile}<div className="tier-settings-heading"><div><h2>把每一份陪伴，取個喜歡的名字。</h2><p>為{creatorName}自訂會員名稱、月費與權益；儲存後會更新粉絲看到的翻頁方案。</p></div><button className="button secondary" onClick={onPreview}>預覽藝人頁<ArrowUpRight size={16} /></button></div><div className="tier-editor-list">{drafts.map((item, index) => <article className="surface tier-editor" key={item.id}><div className="tier-editor-top"><span>LEVEL {String(index + 1).padStart(2, '0')}</span><span>NT${money(Number(item.price) || 0)} / 月</span><button className="icon-button" aria-label={`刪除第${index + 1}個會員等級`} disabled={drafts.length <= 1} onClick={() => setDrafts(items => items.filter(tier => tier.id !== item.id))}><Trash2 size={15} /></button></div><div className="tier-fields"><label>會員名稱<input aria-label={`第${index + 1}級會員名稱`} value={item.name} maxLength={24} onChange={event => update(item.id, 'name', event.target.value)} /></label><label>每月費用（NT$）<input aria-label={`第${index + 1}級會員月費`} type="number" min="1" max="99999" step="1" value={item.price} onChange={event => update(item.id, 'price', event.target.value)} /></label></div><label className="tier-field">一句方案介紹<input aria-label={`第${index + 1}級方案介紹`} maxLength={100} value={item.description} onChange={event => update(item.id, 'description', event.target.value)} /></label><label className="tier-field">會員權益 <small>每行一項</small><textarea aria-label={`第${index + 1}級會員權益`} rows={4} maxLength={500} value={item.benefits} onChange={event => update(item.id, 'benefits', event.target.value)} /></label>
      {profile && <div className="tier-permissions">
        <h4>粉絲在聊天室可傳送</h4>
        {(['allowImages','allowVoice'] as const).map((field,i) => {
          const name = i===0?'圖片':'語音';
          return <label key={field}>{name}<small className={item[field]===false?'':'allowed'}>{item[field]===false?'關閉':'開放'}</small>
            <button type="button" role="switch" aria-label={'第'+(index+1)+'級允許粉絲傳送'+name}
              aria-checked={item[field] ?? true} className={'toggle '+((item[field] ?? true)?'on':'')}
              onClick={() => changeMedia(item.id,field,!(item[field] ?? true))}><i/></button>
          </label>;
        })}
        <p>發布後套用至新留言。文字與藝人廣播不受影響，請同步確認上方權益說明。</p>
      </div>}
    </article>)}</div><button className="button secondary add-tier" disabled={!!profile && drafts.length >= 12} onClick={() => setDrafts(items => [...items, { id: crypto.randomUUID(), name: '', price: '', description: '', benefits: profile ? '會員日常聊天室' : '會員日常聊天室\n文字、圖片與語音分享' }])}><Plus size={16} />新增會員等級</button></>}{tierError && <div className="composer-error" role="alert">{tierError}{onReload && <button type="button" className="text-button" onClick={onReload}>捨棄草稿並載入最新版本</button>}</div>}<div className="tier-save-row"><p>{section==='board'?'發布會一併儲存頭像、姓名、拼貼板與會員分級的修改。離開工作室前請先儲存。':profile ? '保留 1 至 12 個方案。移除的等級會下架，過去版本仍會保留。' : '名稱與價格都由你決定，粉絲一次訂閱一個等級。'}</p><button className="button primary" onClick={saveTiers}><Check size={16} />{saving ? "儲存中…" : profile ? "儲存並發布" : "儲存會員分級"}</button></div></>}
  </section>;
}
