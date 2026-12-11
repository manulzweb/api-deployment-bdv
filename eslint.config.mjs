// eslint.config.mjs

import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist/**', 'coverage/**', 'mock/**'] },
  ...tseslint.configs.recommended,
);
