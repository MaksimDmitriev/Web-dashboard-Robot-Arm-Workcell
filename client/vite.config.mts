import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  root: 'client',
  plugins: [react()],
  server: {
    // 0.0.0.0 lets other devices on the home network open the dashboard. Vite prints the network address.
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    // API_URL lets the Playwright tests point the page at their own API.
    proxy: { '/api': process.env.API_URL ?? 'http://127.0.0.1:3001' },
  },
  // Vitest reuses this config. jsdom imitates a browser page inside Node.
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.tsx'],
    setupFiles: ['src/test-setup.ts'],
    env: { TZ: 'UTC' },
  },
});
