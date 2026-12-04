// @ts-check
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import houseStyle from '../eslint.config.base.mjs';

export default tseslint.config(
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...houseStyle,
  { ignores: ['eslint.config.mjs', 'node_modules/**', 'test-results/**', 'playwright-report/**'] },
);
