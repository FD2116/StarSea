import type { Pool } from 'pg';
import type { Overview } from '../../../shared/workspace.js';
import { inventory, priorities, deferred } from './inventory.js';

// Each feature PR adds an entry. Describe the user-visible change before the implementation.
const releases: Overview['releases'] = [
  {
    date:'2027-01-03', title:'藝人能選擇自己的星空，也能讓粉絲倒數下一次見面',
    branch:'feat/starlight-artist-profiles',
    business:'藝人可以搭配頭像、封面與玻璃質感，安排大卡和小卡。粉絲能看活動倒數、點開問答、複製應援色。原本的會員方案和聊天權限照舊。',
    system:'外觀和拼貼板在同一筆發布保存。舊頁面自動沿用角色配色，手機以單欄閱讀。倒數依台灣時間顯示，不會自動發通知或開啟直播。',
    steps:'在經營設定的「藝人拼貼板」換色、切換星環或全景並加入活動倒數。預覽後發布，另開訪客頁確認新排列，再到發布紀錄核對變更。',
  },
  {
    date:'2027-01-02', title:'藝人能自己編排公開頁、設定聊天權限，粉絲可以先試聽再傳送',
    branch:'feat/chat-controls-roadmap', commit:'4b8a5ae64c24086d22358b43f9073f6690a1b92d',
    business:'藝人可以換頭像、改名稱，選擇是否公開自介、直播連結和喜好，粉絲重新整理就能看到新排列。粉絲與藝人能在錄音時看到實際收音，先試聽再傳送，也能收回自己傳錯的訊息。藝人可讓某級只傳文字、另一級加傳圖片，或只在最高級開放語音。管理者可以按三種角色的影響比較下一步開發順序。',
    system:'藝人資料、拼貼板與方案一起發布。兩個人改到同一版時，系統會擋下過期的修改，發布紀錄可查到這次更動。直播資訊需自行填寫。麥克風測試只留在瀏覽器。播放器顯示波形並可跳轉和調速。只為我刪除只影響本人，收回會清除原文及附件，已下載的副本無法收回。後端依工作室發布的方案版本和本機測試身分把關，付款和正式訂閱仍暫緩。',
    steps:'用 mio 開啟經營設定的「藝人拼貼板」，加入偏好和直播連結，預覽、發布後用訪客頁查看。用 fan 試麥克風、錄音、播放與收回，再用 mio 在會員分級關閉第一級的語音並發布。比較 fan 和 fan2 的按鈕。最後開啟管理中心「開發順序」，看每項的三方影響與驗收目標。',
  },
  {
    date: '2026-12-31', title: '聊天室能傳照片和語音，管理中心能查每一項功能',
    branch: 'feat/chat-media-inventory', commit:'1c98441eba33893baa085c7c9a002250a5737a0d',
    business: '粉絲可以分享照片、錄下想說的話，藝人也能用聲音和圖片向全體會員問候。重開頁面還能回看和播放。共同創業者可以用功能盤點比較三種角色能做什麼、哪些只能展示，以及下一步可以改善什麼。',
    system: '附件和訊息一起寫入資料庫，每次讀圖或播放都要重新檢查登入與聊天室權限。圖片轉檔後保存，錄音最多一分鐘。盤點依本版功能整理，管理者可篩選與匯出，無法看到私人訊息或附件。付款及正式訂閱仍未啟用。',
    steps: '用兩位粉絲和一位藝人分別登入。粉絲傳圖和錄音，確認另一位粉絲看不到。藝人廣播後，兩位粉絲重新整理並試播。最後用管理者登入「功能盤點」，選角色、搜尋「語音」並匯出比對。',
  },
  {
    date: '2026-12-30', title: '留言能累點，點數能換藝人福利',
    branch: 'feat/live-chat-rewards', commit: 'b36693a39a4cbe0ae1602ca7fea134979af48e08',
    business: '粉絲能私下留言給藝人，收到全員廣播，還能靠簽到和首次留言換拍立得或活動入場券。各藝人自己訂任務點數和名額，領取時可核銷。管理者能比較各場活動的參與和兌換情形。這次先開放本機體驗，不收款、不寄送實物。',
    system: '文字訊息會存進資料庫，雙方不用重整就能看到。粉絲看不到別人的留言，管理中心只統計數量。每位藝人的點數分開記帳，重試不重複發點，也不會多兌出最後一份福利。訂閱還沒啟用，YouTube 互動不發點。',
    steps: '用不同瀏覽器分別登入兩位粉絲和一位創作者。粉絲留言後，確認只有本人和創作者看得到，再試全員廣播。用同一位粉絲簽到、兌換，請創作者在工作室核銷。回管理中心看「活動數據」。',
  },
  {
    date: '2026-12-30', title: '改版後，大家從同一個版本驗收',
    branch: 'chore/release-workflow', commit: 'cd49f90d5ed274710df06a49e3412f9029e075fe',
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
    ARRAY(SELECT jsonb_build_object(
      'id', c.id, 'name', c.name, 'campaign', k.title,
      'messages', (SELECT count(*) FROM community.messages WHERE creator_id=c.id AND audience='private'),
      'participants', totals.participants, 'credits', totals.credits, 'claimed', totals.claimed,
      'pending', (SELECT count(*) FROM community.ledger l
        LEFT JOIN community.fulfillments f ON f.redemption_id=l.id
        WHERE l.creator_id=c.id AND l.reason='redemption' AND f.redemption_id IS NULL))
      FROM catalog.public_creators c
      LEFT JOIN community.campaigns k ON k.creator_id=c.id AND k.closed_at IS NULL
      CROSS JOIN LATERAL (
        SELECT count(DISTINCT fan_id) AS participants, COALESCE(sum(amount) FILTER (WHERE amount>0),0) AS credits,
          count(*) FILTER (WHERE amount<0) AS claimed FROM community.ledger WHERE campaign_id=k.id
      ) totals ORDER BY c.featured_order, c.id) AS community,
    (SELECT count(*)::int FROM catalog.publication_log) AS publications,
    ARRAY(SELECT jsonb_build_object('id', l.id, 'actor', a.username, 'creator', c.name,
      'time', l.published_at, 'changes', l.changes)
      FROM catalog.publication_log l JOIN identity.accounts a ON a.id=l.actor_id
      LEFT JOIN catalog.public_creators c ON c.id=l.creator_id
      ORDER BY l.published_at DESC, l.id LIMIT 30) AS recent`);
  return { ...result, releases, inventory, priorities, deferred };
}
