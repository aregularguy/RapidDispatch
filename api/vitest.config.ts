import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Unit tests only for now; database-backed *.int.test.ts files get their own setup in slice 3.
    include: ['src/**/*.test.ts'],
    exclude: ['src/**/*.int.test.ts', 'node_modules/**', 'dist/**'],
  },
});
