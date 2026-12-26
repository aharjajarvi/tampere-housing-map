import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig([
  globalIgnores(['dist/', 'release/', 'coverage/', 'data/']),
  js.configs.recommended,
  tseslint.configs.strict,
  { files: ['src/**/*.ts'], languageOptions: { globals: globals.browser } },
  {
    files: ['pipeline/**/*.ts', '*.config.{js,ts}'],
    languageOptions: { globals: globals.node },
  },
  prettier,
]);
