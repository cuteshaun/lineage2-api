import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";

const eslintConfig = defineConfig([
  ...tseslint.configs.recommended,
  {
    rules: {
      // A leading underscore marks a parameter that is unused on purpose.
      "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_" }],
      "@typescript-eslint/no-unused-expressions": "warn",
    },
  },
  globalIgnores([
    "**/dist/**",
    ".vercel/**",
    // Astro apps: checked by their own builds and typecheck scripts.
    "apps/docs/**",
    "apps/explorer/**",
    "apps/web/**",
  ]),
]);

export default eslintConfig;
