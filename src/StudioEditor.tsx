import { useEffect, useState, type ComponentProps } from 'react';
import { workspaceSchema, type Workspace } from '../shared/workspace';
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
  const [title, setTitle] = useState('');
  const [intro, setIntro] = useState('');
  const [saving, setSaving] = useState(false);
  const [rules, setRules] = useState<ModerationRules>();
  const path = 'studio/' + id;
  const load = (data: Workspace) => {
    setState(data);
    setTitle(data.detail.creator.title);
    setIntro(data.detail.intro);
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
  if (!state || !rules) return <div className="workspace-message" role="status">{error || '正在載入工作室…'}
    {error && <button className="button secondary" onClick={retry}>重新載入</button>}</div>;
  const { revision } = state;

  async function save(tiers: MembershipTier[]) {
    if (!title.trim() || !intro.trim()) throw new Error('請填寫公開標題與自我介紹。');
    setSaving(true);
    try {
      const result = workspaceSchema.parse(await api(path, 'PUT', {
        title, intro, revision,
        plans: tiers.map(tier => ({
          ...(tier.versionId && { planId: tier.id }), name: tier.name, amountTwd: tier.price,
          description: tier.description, benefits: tier.benefits,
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
    <CreatorSettings {...props} rules={rules} onRules={saveRules} key={state.revision} tiers={toCatalog([state.detail]).initialTiers[id]} onTiers={save}
      onReload={retry} saving={saving} profile={<section className="surface public-fields">
        <div><h2>公開個人資料</h2><p>標題、介紹與下方所有方案會一起發布，儲存後立即公開。</p></div>
        <label>公開標題<input value={title} maxLength={80} onChange={event => setTitle(event.target.value)} /></label>
        <label>自我介紹<textarea rows={3} value={intro} maxLength={800} onChange={event => setIntro(event.target.value)} /></label>
      </section>}/>
  </fieldset>;
}
