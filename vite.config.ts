import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath, URL } from 'node:url';
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('.', import.meta.url)) } },
  server: {
    proxy: Object.fromEntries(
      ['/api', '/metrics', '/health'].map((p) => [p, 'http://127.0.0.1:'+(process.env.APP_PORT||8080)]),
    ),
  },
});
