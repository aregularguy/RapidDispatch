import { defineConfig } from 'vitest/config';
import { TEST_DATABASE_URL } from './src/test/env.js';

export default defineConfig({
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          include: ['src/**/*.test.ts'],
          exclude: ['src/**/*.int.test.ts', 'src/**/*.localstack.test.ts', 'node_modules/**', 'dist/**'],
        },
      },
      {
        extends: true,
        test: {
          name: 'integration',
          include: ['src/**/*.int.test.ts'],
          // Never the dev database: integration tests empty the tables before every test.
          env: { DATABASE_URL: TEST_DATABASE_URL, QUEUE_DRIVER: 'memory' },
          globalSetup: ['src/test/global-setup.ts'],
          // Test files share one database, so run them one after another.
          fileParallelism: false,
        },
      },
      {
        extends: true,
        test: {
          // Talks to LocalStack's SQS; run on demand with `npm run test:sqs`.
          name: 'localstack',
          include: ['src/**/*.localstack.test.ts'],
          testTimeout: 30_000,
        },
      },
    ],
  },
});
