import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
    environmentMatchGlobs: [
      ['tests/auth-and-navigation.test.tsx', 'jsdom'],
      ['tests/offline-sync.test.ts', 'jsdom'],
      ['tests/report-ui.test.tsx', 'jsdom'],
      ['tests/backend.test.ts', 'node'],
      ['tests/security-and-workflows.test.ts', 'node'],
    ],
    setupFiles: ['./tests/setup.ts'],
    testTimeout: 30000,
    hookTimeout: 30000,
    fileParallelism: false,
  },
});
