import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, LogOut, UserRound } from 'lucide-react';
import type { Account } from '../shared/workspace';
import './workspace.css';

export const roleName = { fan: '粉絲', creator: '創作者', admin: '管理者' };

export async function api<T>(path: string, method = 'GET', payload?: unknown): Promise<T> {
  const response = await fetch('/v1/' + path, {
    method, cache: 'no-store', signal: AbortSignal.timeout(15000),
    ...(payload !== undefined && {
      headers: { 'Content-Type': 'application/json', 'X-StarSea-Action': '1' },
      body: JSON.stringify(payload),
    }),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new Error(result?.title || '無法連線，請稍後重試。');
  return result;
}

function resetSession(user: Account | null) {
  window.location.hash = user?.role === 'creator' ? 'studio' : user?.role === 'admin' ? 'admin' : user?.role === 'fan' ? 'chat' : 'discover';
  window.location.reload();
}

export function useAccount(offline: boolean) {
  const [user, setUser] = useState<Account | null>();
  useEffect(() => {
    if (offline) return;
    let active = true;
    let last: string | null | undefined;
    let sequence = 0;
    const check = async () => {
      const request = ++sequence;
      const current = await api<{ user: Account | null }>('me').then(r => r.user).catch(() => undefined);
      if (!active || sequence !== request) return;
      // A failed background check must not clear the creator's unsaved draft.
      if (current === undefined) {
        if (last === undefined) setUser(null);
        return;
      }
      if (last !== undefined && last !== (current?.id ?? null)) {
        if (current) resetSession(current);
        else setUser(null);
      } else setUser(current);
      last = current?.id ?? null;
    };
    void check();
    const interval = window.setInterval(check, 60000);
    window.addEventListener('focus', check);
    return () => { active = false; window.clearInterval(interval); window.removeEventListener('focus', check); };
  }, [offline]);
  return user;
}

export function LoginForm() {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const data = Object.fromEntries(new FormData(event.currentTarget));
      const { user } = await api<{ user: Account }>('auth/login', 'POST', data);
      resetSession(user);
    } catch (err) {
      setError(err instanceof TypeError ? '目前無法連線，請稍後再試。' : (err as Error).message);
      setBusy(false);
    }
  }
  return <form className="account-form" onSubmit={submit}>
    <p>粉絲可留言、累點和兌換福利。創作者可以廣播、管理活動和會員方案。管理者可查看統計與開發日誌。</p>
    <label>帳號<input name="username" required maxLength={64} autoComplete="username" placeholder="輸入帳號" /></label>
    <label>密碼<input name="password" required maxLength={256} type="password" autoComplete="current-password" placeholder="輸入密碼" /></label>
    {error && <p role="alert" className="composer-error">{error}</p>}
    <button className="button primary full" disabled={busy}>{busy ? '正在登入…' : '登入星海'}<ArrowRight size={16}/></button>
    <small>目前限本機驗收。帳號由專案管理者提供，登入有效期為 8 小時。</small>
  </form>;
}

export function AccountTools({ user, onLogin, go, onError }: {
  user?: Account | null; onLogin: () => void; go: (page: 'studio' | 'admin' | 'discover') => void; onError: (text: string) => void;
}) {
  async function logout() {
    try {
      await api('auth/logout', 'POST', {});
      resetSession(null);
    } catch { onError('未成功登出，請確認連線後重試。'); }
  }
  return <div className="account-tools">
    {!user ? <button className="account-link" onClick={onLogin} disabled={user === undefined}><UserRound size={15}/>登入</button> :
      <><button className="account-link" title={user.displayName} onClick={() => go(user.role === 'creator' ? 'studio' : user.role === 'admin' ? 'admin' : 'discover')}>
        <UserRound size={15}/>{user.role === 'creator' ? '工作室' : user.role === 'admin' ? '管理中心' : user.displayName}
      </button><button className="icon-button" onClick={logout} title="登出" aria-label="登出"><LogOut size={17}/></button></>}
  </div>;
}
