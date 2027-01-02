import { useEffect, useState, type ReactNode } from 'react';
import { detailSchema, expandedPageSchema, type CreatorDetail } from '../shared/catalog';
import { toCatalog, type Catalog } from './discoveryData';
import './catalog.css';

export const offlineDemo = import.meta.env.MODE === 'demo';

async function load(signal: AbortSignal) {
  if (offlineDemo) {
    const fixture = await import('../db/fixtures/catalog.json');
    return toCatalog(detailSchema.array().parse(fixture.default));
  }
  const details: CreatorDetail[] = [];
  const ids = new Set<string>();
  let cursor: string | null = null;
  do {
    const params: URLSearchParams = new URLSearchParams({ include: 'plans', limit: '100' });
    if (cursor) params.set('cursor', cursor);
    const response = await fetch('/v1/creators?' + params, { signal, cache: 'no-store' });
    if (!response.ok) throw new Error('Catalog unavailable');
    const page = expandedPageSchema.parse(await response.json());
    if (!page.items.length && page.nextCursor) throw new Error('Invalid catalog cursor');
    for (const { intro, appearance, board, plans, termsVersion, ...creator } of page.items) {
      if (ids.has(creator.id)) throw new Error('Catalog changed while loading');
      ids.add(creator.id);
      details.push({ creator, intro, appearance, board, plans, termsVersion });
    }
    cursor = page.nextCursor;
    if (!cursor && details.length !== page.total) throw new Error('Incomplete catalog');
  } while (cursor);
  return toCatalog(details);
}

export default function CatalogGate({ children }: { children: (data: Catalog) => ReactNode }) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<'loading' | 'error' | Catalog>('loading');
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const timeout = window.setTimeout(() => controller.abort(), 12000);
    load(controller.signal)
      .then(data => { if (active) setState(data); })
      .catch(() => { if (active) setState('error'); })
      .finally(() => window.clearTimeout(timeout));
    return () => { active = false; controller.abort(); window.clearTimeout(timeout); };
  }, [attempt]);

  if (typeof state !== 'string' && state.creators.length) return children(state);
  const loading = state === 'loading';
  const failed = state === 'error';
  return <main className="catalog-status" aria-busy={loading}>
    <div role={failed ? 'alert' : 'status'}>
      <small>STARSEA　星海</small>
      <h1>{loading ? '正在載入創作者…' : failed ? '暫時無法載入創作者' : '目前還沒有公開的創作者'}</h1>
      {!loading && <button className="button primary" onClick={() => {
        setState('loading');
        setAttempt(n => n + 1);
      }}>{failed ? '重新嘗試' : '重新整理'}</button>}
    </div>
  </main>;
}
