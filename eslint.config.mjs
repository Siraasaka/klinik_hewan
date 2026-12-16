import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const isAllowedComment = (value) => {
  const text = value.trim();
  return (
    /^\/\s*<\s*(?:reference|amd-module|amd-dependency)/.test(text) ||
    /^!/.test(text) ||
    /^(?:eslint|global|exported)(?:-|$|\s)/.test(text) ||
    /^@ts-(?:ignore|expect-error|nocheck|check)\b/.test(text) ||
    /^prettier-ignore\b/.test(text) ||
    /^@(?:preserve|license)\b/.test(text)
  );
};

const noComments = {
  meta: {
    type: "problem",
    schema: [],
    messages: { forbidden: "Komentar tidak diizinkan di kode." },
  },
  create(context) {
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          if (isAllowedComment(comment.value)) continue;
          context.report({ loc: comment.loc, messageId: "forbidden" });
        }
      },
    };
  },
};

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "wa-worker/**",
  ]),
  {
    plugins: { lokal: { rules: { "no-comments": noComments } } },
    rules: { "lokal/no-comments": "error" },
  },
]);

export default eslintConfig;
