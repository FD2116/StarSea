import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const proxy = { '/v1': 'http://127.0.0.1:4310', '/health': 'http://127.0.0.1:4310' };

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  base: './',
  build: { rollupOptions: { output: { inlineDynamicImports: mode === 'demo' } } },
  server: {
    port: 5173,
    strictPort: true,
    proxy,
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.starsea/**', '**/artifacts/**'] },
    watch: { ignored: ['**/.starsea/**', '**/artifacts/**'] },
  },
  preview: { proxy },
}));
