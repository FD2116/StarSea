import { useCallback, useEffect, useRef, useState } from 'react';
import type { Account } from '../shared/workspace';
import type { Room } from '../shared/community';

class RequestError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export function useRoom(user: Account, artist: string) {
  const [room, setRoom] = useState<Room>();
  const [error, setError] = useState('');
  const [live, setLive] = useState(false);
  const [run, setRun] = useState(0);
  const refresh = useRef(() => {});
  const path = '/v1/rooms/' + artist;

  const request = useCallback(async <T,>(suffix: string, data?: object): Promise<T> => {
    let response;
    const form = data instanceof FormData;
    try {
      response = await fetch(path + suffix, {
        method: data ? 'POST' : 'GET',
        headers: { 'X-StarSea-Viewer': user.id, ...(data && { 'X-StarSea-Action':'1' }),
          ...(data && !form && { 'Content-Type':'application/json' }) },
        cache:'no-store', signal:AbortSignal.timeout(form ? 60000 : 15000),
        body:form ? data : data ? JSON.stringify(data) : undefined,
      });
    } catch { throw new Error('連線中斷，請稍後再試。'); }
    const body = await response.json().catch(() => null);
    if (!response.ok || !body) {
      const message = body?.title ?? '服務暫時無法使用。';
      if (response.status === 401 || (response.status === 403 && !['MEDIA_FORBIDDEN','NOT_SENDER'].includes(body?.code))) {
        setError(message);
        setRoom(undefined);
      }
      throw new RequestError(response.status, message);
    }
    return body;
  }, [path, user.id]);

  useEffect(() => {
    let active = true, loading = false, dirty = false;
    let stream: EventSource | undefined;
    // Subscribe only after the first authorized snapshot. The opening event closes the gap.
    const load = async () => {
      if (!active) return;
      if (loading) { dirty = true; return; }
      loading = true;
      try {
        const state = await request<Room>('');
        if (!active || state.viewer !== user.id) return;
        setRoom(state);
        setError('');
        if (!stream) {
          stream = new EventSource(path + '/events');
          stream.onopen = () => { if (active) setLive(true); };
          stream.onerror = () => {
            if (!active) return;
            setLive(false);
            void load();
          };
          stream.addEventListener('refresh', load);
          stream.addEventListener('revoked', () => {
            stream?.close();
            if (active) {
              setLive(false);
              setRoom(undefined);
              setError('連線已關閉，請重新確認登入與權限。');
            }
          });
        }
      } catch (err) {
        if (!active) return;
        setError((err as Error).message);
        if (err instanceof RequestError && [401,403].includes(err.status)) {
          stream?.close();
          setLive(false);
        }
      } finally {
        loading = false;
        if (dirty) { dirty = false; void load(); }
      }
    };
    refresh.current = load;
    void load();
    // A failed HTTP handshake can permanently close an EventSource, unlike a dropped connection.
    const recover = () => {
      if (stream?.readyState === EventSource.CLOSED) stream = undefined;
      void load();
    };
    const fallback = window.setInterval(() => { if (stream?.readyState !== EventSource.OPEN) recover(); }, 8000);
    window.addEventListener('online',recover);
    window.addEventListener('focus',recover);
    return () => {
      active = false;
      stream?.close();
      window.clearInterval(fallback);
      window.removeEventListener('online',recover);
      window.removeEventListener('focus',recover);
    };
  }, [path,request,run,user.id]);

  async function act<T = {points?:number}>(suffix: string, body: object) {
    try { return await request<T>(suffix,body); }
    finally { refresh.current(); }
  }
  return { room, error, live, request, act, retry: () => { setError(''); setRun(n => n+1); } };
}
export type RoomClient = ReturnType<typeof useRoom>;
export const dateLabel = (date: string) => new Date(date).toLocaleString('zh-TW', {
  timeZone:'Asia/Taipei', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hour12:false,
});
