import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

const maxFunctionLines = [
  "error",
  {
    max: 20,
    skipBlankLines: true,
    skipComments: true
  }
];

export default [
  {
    ignores: [
      "**/dist/**",
      "**/coverage/**",
      "node_modules/**",
      "**/*.test.ts",
      "**/*.cjs",
      "apps/web/src/**/*.vue"
    ]
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.browser
      },
      parserOptions: {
        project: "./tsconfig.json",
        tsconfigRootDir: import.meta.dirname,
        extraFileExtensions: [".vue"]
      }
    },
    rules: {
      "max-lines-per-function": maxFunctionLines,
      "@typescript-eslint/consistent-type-imports": "error",
      "@typescript-eslint/no-misused-promises": "error"
    }
  }
];
