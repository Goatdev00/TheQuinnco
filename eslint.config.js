import astro from 'eslint-plugin-astro';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

const rootPath = {
  selector: 'JSXAttribute[name.name=/^(href|src|poster|action)$/] > Literal[value=/^\\//]',
  message: 'Usa url() de src/lib/url.ts: una ruta escrita a mano se rompe bajo BASE_PATH.',
};

export default defineConfig(
  {
    ignores: ['dist*/', '.astro/', '_raw/', 'node_modules/', 'playwright-report/', 'test-results/'],
  },
  ...tseslint.configs.strict,
  ...astro.configs['flat/recommended'],
  {
    rules: {
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'no-console': 'off',
      'no-restricted-syntax': ['error', rootPath],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  { files: ['src/**'], rules: { 'no-console': 'error' } },
);
