import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier';

export default tseslint.config(
  js.configs.recommended,
  ...tseslint.configs.recommended,
  prettier,
  {
    ignores: ['**/dist/**', '**/.next/**', '**/node_modules/**', '**/.turbo/**'],
  },
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      'no-restricted-properties': [
        'error',
        {
          object: 'process',
          property: 'env',
          message: 'Do not read process.env directly; use @slotly/config or AppConfigService.',
        },
      ],
    },
  },
  {
    files: [
      '**/config/**/*.ts',
      'packages/config/src/**/*.ts',
      '**/*.test.ts',
      '**/*.test.tsx',
      '**/test/**/*.ts',
    ],
    rules: {
      'no-restricted-properties': 'off',
    },
  },
);
