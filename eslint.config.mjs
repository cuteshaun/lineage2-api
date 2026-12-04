import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";

const eslintConfig = defineConfig([
  ...tseslint.configs.recommended,
  {
    rules: {
      "@typescript-eslint/no-unused-vars": "warn",
      "@typescript-eslint/no-unused-expressions": "warn",
    },
  },
  globalIgnores([
    "**/dist/**",
    ".vercel/**",
    ".next/**",
    // Astro apps: checked by their own builds and typecheck scripts.
    "apps/docs/**",
    "apps/explorer/**",
    "apps/web/**",
  ]),
]);

export default eslintConfig;
