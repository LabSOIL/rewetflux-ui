import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'test-results', 'playwright-report'] },
  // Flat config lints .js, .mjs and .cjs by default; the components are .jsx.
  { files: ['**/*.{js,jsx,mjs,cjs,ts,tsx}'] },
  js.configs.recommended,
  react.configs.flat.recommended,
  react.configs.flat['jsx-runtime'],
  {
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      // React 19 no longer checks propTypes, so declaring them would add code that never runs.
      'react/prop-types': 'off',
    },
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: globals.browser,
    },
    settings: { react: { version: 'detect' } },
  },
  {
    files: ['**/*.ts', '**/*.tsx'],
    extends: [tseslint.configs.recommended],
  },
  // Tests, the e2e specs and the tool configs also run under Node.
  {
    files: ['**/*.test.{js,jsx,ts,tsx}', 'e2e/**', '*.config.{js,mjs,ts}'],
    languageOptions: { globals: { ...globals.node } },
  },
  {
    files: ['prettier.config.js'],
    languageOptions: { sourceType: 'commonjs' },
  },
  prettier,
);
