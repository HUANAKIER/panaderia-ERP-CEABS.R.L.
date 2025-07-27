import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['**/__tests__/**/*accessibility*.test.{ts,tsx}'],
    coverage: {
      reporter: ['text', 'json', 'html'],
      reportsDirectory: 'coverage/accessibility',
    },
    testTimeout: 10000,
    globals: true,
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
});