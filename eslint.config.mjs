// @ts-check
import eslint from '@eslint/js';
import eslintPluginPrettierRecommended from 'eslint-plugin-prettier/recommended';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: ['eslint.config.mjs', 'dist/**', 'coverage/**', 'drizzle/**'],
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  eslintPluginPrettierRecommended,
  {
    languageOptions: {
      globals: {
        ...globals.node,
      },
      sourceType: 'commonjs',
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-floating-promises': 'warn',
      '@typescript-eslint/no-unsafe-argument': 'warn',
      'prettier/prettier': ['error', { endOfLine: 'auto' }],
    },
  },

  /**
   * Architectural boundaries, enforced rather than trusted to discipline.
   *
   * The AWS SDK is confined to `src/storage/`. Every candidate object store in
   * IMPLEMENTATION_PLAN §2.7 speaks S3, so keeping that import in one module is
   * what makes switching provider a new adapter plus an env change instead of a
   * refactor (§18).
   *
   * `scripts/` is outside this boundary on purpose: those are administrative
   * one-offs run by a human against a bucket, not application code paths, and
   * routing bucket configuration through a runtime port would be a fiction.
   */
  {
    files: ['src/**/*.ts', 'api/**/*.ts'],
    ignores: ['src/storage/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@aws-sdk/*'],
              message:
                'Object storage access belongs in src/storage/ behind the StorageProvider port. Inject STORAGE_PROVIDER instead.',
            },
          ],
        },
      ],
    },
  },

  /**
   * `process.env` is confined to config, instrumentation and the entrypoints.
   * Everything else reads `ConfigService<Env, true>`, so a missing variable is a
   * boot-time failure with a clear message rather than an `undefined` that
   * surfaces later as a 500.
   */
  {
    files: ['src/**/*.ts'],
    ignores: ['src/config/**', 'src/instrument.ts', 'src/main.ts', 'src/**/*.spec.ts'],
    rules: {
      'no-restricted-properties': [
        'error',
        {
          object: 'process',
          property: 'env',
          message:
            'Read configuration through ConfigService<Env, true> so it is validated at boot. Declare new variables in src/config/env.schema.ts.',
        },
      ],
    },
  },

  // Tests reach into private fields and build partial fakes on purpose.
  {
    files: ['**/*.spec.ts', 'test/**/*.ts'],
    rules: {
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/no-unsafe-return': 'off',
      '@typescript-eslint/unbound-method': 'off',
    },
  },
);
