import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    root: './',
    include: ['**/*.spec.ts', '**/*.e2e-spec.ts'],
    // Runs before any test module is imported — see test/test-env.ts for why
    // that ordering is load-bearing.
    setupFiles: ['./test/test-env.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      exclude: [
        'node_modules/',
        'dist/',
        'drizzle/',
        'test/',
        '*.config.*',
        // Schema declarations and DI wiring — nothing to assert that the
        // migration and the e2e boot don't already cover.
        'src/db/schema/**',
        'src/**/*.module.ts',
        'src/instrument.ts',
        'src/main.ts',
        'api/**',
      ],
    },
  },
  plugins: [swc.vite()],
});
