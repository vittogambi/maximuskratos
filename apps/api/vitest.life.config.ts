import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: [
      'test/life-domain.test.ts',
      'test/life-persist.db.test.ts',
      'test/life-http.db.test.ts',
      'test/life-foundation-domain.test.ts',
      'test/life-foundation.db.test.ts',
    ],
    fileParallelism: false,
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
  resolve: {
    alias: {
      '@mk/database': resolve(__dirname, '../../packages/database/src/index.ts'),
      '@mk/matrix-engine': resolve(__dirname, '../../packages/matrix-engine/src/index.ts'),
      '@mk/experience-engine': resolve(__dirname, '../../packages/experience-engine/src/index.ts'),
      '@mk/ikigai-engine': resolve(__dirname, '../../packages/ikigai-engine/src/index.ts'),
    },
  },
});
