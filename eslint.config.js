import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import i18next from 'eslint-plugin-i18next';

export default tseslint.config(
  { ignores: ['dist', 'node_modules', '.vercel'] },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: { ecmaVersion: 2022, globals: globals.browser },
    plugins: { 'react-hooks': reactHooks, i18next },
    rules: {
      ...reactHooks.configs.recommended.rules,
      // Multilingual-ready rule: no hard-coded user-facing text in JSX or
      // in user-facing attributes. Course content lives in src/data, not JSX.
      'i18next/no-literal-string': [
        'error',
        {
          mode: 'jsx-only',
          // Formatter style names (f.date(x, 'weekday')) are identifiers, not copy.
          words: { exclude: ['^(short|medium|long|weekday|weekdayNarrow|weekdayShort|dayNumber|monthYear|dayMonth)$'] },
          'jsx-attributes': {
            include: ['aria-label', 'aria-description', 'placeholder', 'alt', 'title', 'label', 'description', 'message'],
          },
        },
      ],
    },
  },
  {
    // Server and test code run in Node; tests read loosely-typed JSON responses.
    files: ['server/**/*.ts', 'api/**/*.ts', 'scripts/**/*.ts', 'tests/**/*.ts'],
    languageOptions: { globals: globals.node },
  },
  { files: ['tests/**/*.ts'], rules: { '@typescript-eslint/no-explicit-any': 'off' } },
);
