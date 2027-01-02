import { useEffect, useState, type ComponentProps } from 'react';
import { workspaceSchema, type Workspace } from '../shared/workspace';
import BoardEditor, { type ProfileDraft } from './BoardEditor';
import { blockSchema } from '../shared/board';
import { api } from './Account';
import CreatorSettings from './CreatorSettings';
import { toCatalog, type Creator } from './discoveryData';
import type { MembershipTier, ModerationRules } from './membership';

type Props = Omit<ComponentProps<typeof CreatorSettings>, 'tiers' | 'onTiers'> & {
  id: string;
  onPublished: (creator: Creator, tiers: MembershipTier[]) => void;
};

export default function StudioEditor({ id, onPublished, ...props }: Props) {
  const [state, setState] = useState<Workspace>();
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [draft,setDraft] = useState<ProfileDraft>();
  const change = (patch:Partial<ProfileDraft>) => setDraft(current => current && {...current,...patch});
  const [saving, setSaving] = useState(false);
  const [rules, setRules] = useState<ModerationRules>();
  const path = 'studio/' + id;
  const load = (data: Workspace) => {
    setState(data);
    const {name,nameEn,title} = data.detail.creator;
    setDraft({name,nameEn,title,intro:data.detail.intro,appearance:data.detail.appearance,board:data.detail.board});
  };
  useEffect(() => {
    let active = true;
    Promise.all([api(path),api<ModerationRules>('rooms/'+id+'/moderation')]).then(([result,current]) => {
      if (active) { load(workspaceSchema.parse(result)); setRules(current); }
    })
      .catch(err => { if (active) setError(err instanceof TypeError ? '無法載入工作室資料。' : err.message); });
    return () => { active = false; };
  }, [path, id, reload]);
  const retry = () => { setState(undefined); setError(''); setReload(n => n + 1); };
  async function saveRules(next: ModerationRules) {
    setSaving(true);
    try {
      const saved = await api<ModerationRules>('rooms/'+id+'/moderation','PUT',next);
      setRules(saved);
      props.onRules(saved);
      props.onNotice('已儲存禁忌詞設定，將套用至新留言。');
    } catch { props.onNotice('無法儲存禁忌詞設定，請稍後再試。'); }
    finally { setSaving(false); }
  }
  if (!state || !rules || !draft) return <div className="workspace-message" role="status">{error || '正在載入工作室…'}
    {error && <button className="button secondary" onClick={retry}>重新載入</button>}</div>;
  const { revision } = state;
  const { name,nameEn,title,intro,appearance,board,avatar } = draft;
  const catalog = toCatalog([state.detail]);

  async function save(tiers: MembershipTier[]) {
    if (!name.trim() || !nameEn.trim()) throw new Error('請在藝人拼貼板填寫名稱和別名。');
    const invalid = board.findIndex(item=>!blockSchema.safeParse(item).success);
    if (invalid>=0) throw new Error('請檢查拼貼板第 '+(invalid+1)+' 個模組，確認標題、內容、活動時間或 HTTPS 連結是否填妥。');
    if (!title.trim() || !intro.trim()) throw new Error('請填寫公開標題與自我介紹。');
    setSaving(true);
    try {
      const result = workspaceSchema.parse(await api(path, 'PUT', {
        name, nameEn, appearance, board, avatar, title, intro, revision,
        plans: tiers.map(tier => ({
          ...(tier.versionId && { planId: tier.id }), name: tier.name, amountTwd: tier.price,
          description: tier.description, benefits: tier.benefits,
          allowImages:tier.allowImages ?? true, allowVoice:tier.allowVoice ?? true,
        })),
      }));
      const saved = toCatalog([result.detail]);
      onPublished(saved.creators[0], saved.initialTiers[id]);
      load(result);
      props.onNotice(result.changed ? '已儲存到資料庫，粉絲重新整理就能看到新版。' : '與目前公開內容相同，沒有新增版本。');
    } catch (err) {
      if (err instanceof TypeError || (err as Error).name === 'TimeoutError') {
        throw new Error('未能確認儲存結果。請確認連線後，另開分頁核對最新內容。');
      }
      throw err;
    } finally { setSaving(false); }
  }

  return <fieldset disabled={saving} className="studio-editor">
    <CreatorSettings {...props} rules={rules} onRules={saveRules} key={state.revision} tiers={catalog.initialTiers[id]} onTiers={save}
      board={<BoardEditor original={catalog.creators[0]} draft={draft} change={change} processing={setSaving} fallback={state.defaultPortrait}/>}
      onReload={retry} saving={saving} profile={<section className="surface public-fields">
        <div><h2>公開個人資料</h2><p>到「藝人拼貼板」更換頭像、名稱與排列。儲存會一起發布個人資料、拼貼板與會員方案。</p></div>
        <label>公開標題<input value={title} maxLength={80} onChange={event => change({title:event.target.value})} /></label>
        <label>自我介紹<textarea rows={3} value={intro} maxLength={800} onChange={event => change({intro:event.target.value})} /></label>
        {!board.some(b=>b.kind==='intro') && <p>拼貼板未放入自介，訪客看不到此段內容。</p>}
      </section>}/>
  </fieldset>;
}
