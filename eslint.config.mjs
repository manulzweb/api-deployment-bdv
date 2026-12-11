// eslint.config.mjs

import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist/**', 'coverage/**', 'src/generated/**'] },
  ...tseslint.configs.recommended,
);
