export default {
  '*.{ts,tsx,js,mjs,cjs}': ['eslint --max-warnings=0', 'prettier --check'],
  '*.{json,md,yml,yaml}': ['prettier --check'],
};
