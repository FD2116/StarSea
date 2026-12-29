import type { Pool } from 'pg';
import type { Overview } from '../../../shared/workspace.js';

// Each feature PR adds an entry. Describe the user-visible change before the implementation.
const releases: Overview['releases'] = [
  {
    date: '2026-12-30', title: '改版後，大家從同一個版本驗收',
    branch: 'chore/release-workflow',
    business: '過去不同功能可能留在不同分支，驗收時容易漏看。現在登入、會員方案和管理中心都在主線，團隊可以用同一份內容示範。每次交付也會附上修改摘要與時間。',
    system: '每次改版從最新的主線開始。測試通過後，開發者建立合併請求（PR），核對內容後合併到 main，再把本機同步到相同版本。這個流程不會自動部署到正式網站。',
    steps: '從管理中心查看本次開發日誌，再對照交付報告中的 PR 連結。打開 GitHub，確認合併目標是 main，且合併紀錄和報告中的版本號一致。',
  },
  {
    date: '2026-12-30', title: '創作者可以自己更新方案了',
    branch: 'feat/identity-studio-admin', commit: 'b7eb9e49b90ab836c0ae1f54473f96769439f202',
    business: '以前改完月費，一重新整理就消失。現在創作者自己就能更新介紹和方案，粉絲重新整理就看得到。管理者可以查看誰改了哪個價格。這一步還不會向粉絲收費。',
    system: '網站會先確認登入者和他負責的創作者。每次發布會一起保存方案和操作紀錄，舊價格也會保留。如果兩人同時編輯，較晚送出的舊內容會被擋下。',
    steps: '登入創作者帳號，在經營設定改一個方案並儲存。重開藝人頁確認，再用管理者帳號查看「發布紀錄」。',
  },
  {
    date: '2026-12-30', title: '三位創作者有了共用的公開目錄',
    branch: 'feat/postgres-catalog', commit: 'df08f3bae04d68e5ae97e8c47121a4fde0a7cf9d',
    business: '粉絲從探索頁和個人頁看到同一份方案。最初匯入了三位創作者和九個方案，換一台裝置也能看到相同的公開價格。',
    system: '把原本寫在畫面裡的資料移到 PostgreSQL。網站透過 API 讀取公開內容，下架的方案會從清單移除。連線失敗時會提示重試。',
    steps: '從探索頁點進任一位創作者，對照這裡的「公開目錄」，確認每一級的月費。',
  },
];

export async function overview(db: Pool): Promise<Overview> {
  const { rows: [result] } = await db.query(`SELECT
    ARRAY(SELECT jsonb_build_object('role', role, 'count', count(*))
      FROM identity.accounts WHERE enabled GROUP BY role ORDER BY role) AS accounts,
    ARRAY(SELECT jsonb_build_object('id', c.id, 'name', c.name, 'prices',
      ARRAY(SELECT amount_twd FROM catalog.public_plans WHERE creator_id=c.id ORDER BY display_order))
      FROM catalog.public_creators c ORDER BY c.featured_order, c.id) AS creators,
    (SELECT count(*)::int FROM catalog.publication_log) AS publications,
    ARRAY(SELECT jsonb_build_object('id', l.id, 'actor', a.username, 'creator', c.name,
      'time', l.published_at, 'changes', l.changes)
      FROM catalog.publication_log l JOIN identity.accounts a ON a.id=l.actor_id
      LEFT JOIN catalog.public_creators c ON c.id=l.creator_id
      ORDER BY l.published_at DESC, l.id LIMIT 30) AS recent`);
  return { ...result, releases };
}
