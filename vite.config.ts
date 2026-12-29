import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Preserve the browser's Host header so the API can compare it to Origin.
const api = { target: 'http://127.0.0.1:4310', changeOrigin: false };
const proxy = { '/v1': api, '/health': api };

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
