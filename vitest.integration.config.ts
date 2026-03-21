import { defineConfig } from 'vitest/config';
import { config } from 'dotenv';

// Load environment variables from .env file
config();

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['tests/integration/**/*.integration.test.ts'],
    // Integration tests may take longer due to real database operations
    testTimeout: 60000,
    hookTimeout: 30000,
    // Run integration tests sequentially to avoid database conflicts
    pool: 'forks',
    // Vitest 4: forks options now at test level (not poolOptions.forks)
    // @ts-expect-error - Vitest 4 type definitions may be outdated
    forks: {
      singleFork: true,
    },
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/index.ts'],
    },
  },
});
