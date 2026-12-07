import stylistic from "@stylistic/eslint-plugin";
import tseslint from "typescript-eslint";

/**
 * Prettier owns layout (quotes, semicolons, indentation, wrapping).
 * ESLint covers what Prettier cannot: braces, blank lines between logical
 * chunks and a few readability rules.
 */
export default tseslint.config(
    { ignores: ["dist", "node_modules", "public", "release", ".release", "target", "crates"] },
    {
        files: ["**/*.{ts,tsx,js}"],
        languageOptions: { parser: tseslint.parser },
        plugins: { "@stylistic": stylistic },
        rules: {
            curly: ["error", "all"],
            "one-var": ["error", "never"],
            "no-nested-ternary": "off",
            "@stylistic/max-statements-per-line": ["error", { max: 1 }],
            "@stylistic/lines-between-class-members": ["error", "always", { exceptAfterSingleLine: true }],
            "@stylistic/padding-line-between-statements": [
                "error",
                { blankLine: "always", prev: "*", next: ["return", "function", "class", "export"] },
                { blankLine: "always", prev: ["block-like", "function", "class"], next: "*" },
                { blankLine: "always", prev: "*", next: ["block-like", "for", "if", "while", "switch"] },
                { blankLine: "always", prev: "import", next: "*" },
                { blankLine: "any", prev: "import", next: "import" },
                { blankLine: "any", prev: "export", next: "export" },
            ],
        },
    },
);
