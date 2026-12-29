// Run both HTTP servers in one terminal. PostgreSQL has its own lifecycle.
import { createServer } from 'vite';

const web = await createServer({ server: { host: '127.0.0.1' } });
try {
  await web.listen();
  await import('../apps/api/src/main.ts');
  web.printUrls();
} catch (error) {
  await web.close();
  throw error;
}
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => { void web.close(); });
}
