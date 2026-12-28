import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import reactHooks from "eslint-plugin-react-hooks";
import simpleImportSort from "eslint-plugin-simple-import-sort";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    // stories/support/forge-contract/ holds forge's client contracts as they came and what the
    // generator wrote from them: compared byte for byte (tests/codegen.test.ts), never rewritten
    // by a formatter.
    ignores: [
      "**/dist/**",
      "**/node_modules/**",
      "**/storybook-static/**",
      "stories/support/forge-contract/**",
      "stories/support/imports-contract/**",
      "tests/docs/.examples/**",
    ],
  },
  js.configs.recommended,
  tseslint.configs.recommended,
  prettier,
  {
    plugins: { "simple-import-sort": simpleImportSort, "react-hooks": reactHooks },
    rules: {
      "simple-import-sort/imports": "error",
      "simple-import-sort/exports": "error",
      "@typescript-eslint/consistent-type-imports": "error",
      // `import { type Meta } from "x"` with `verbatimModuleSyntax` is emitted as
      // `import {} from "x"`: the application loads the module at runtime for nothing, and two
      // files that share only types become a cycle.
      "@typescript-eslint/no-import-type-side-effects": "error",
      // The same rule tsc applies with noUnusedParameters: a leading `_` says "unused on
      // purpose" — a slot marker component that only declares its props, a key dropped
      // from a rest spread.
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_", ignoreRestSiblings: true },
      ],
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",
    },
  },
  {
    // `value as unknown as X` turns the compiler off: two types that do not overlap are a
    // mistake it would have said. One assertion (`as X`) is still checked; an annotation, more.
    // Where nothing else will do, the line says why (`eslint-disable-next-line … -- reason`).
    // Tests and stories fake on purpose what they do not need: only the package is held to it.
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "TSAsExpression > TSAsExpression[typeAnnotation.type='TSUnknownKeyword']",
          message:
            "`as unknown as` turns the compiler off: annotate, assert once, or say why it cannot.",
        },
        {
          // The export side of `no-import-type-side-effects`: emitted as `export {} from "x"`.
          selector:
            "ExportNamedDeclaration[exportKind='value'][source]:not(:has(ExportSpecifier[exportKind='value']))",
          message:
            'Only types: write `export type { … } from "…"`, or the module loads for nothing.',
        },
      ],
    },
  },
  {
    // A story's `render()` is a component Storybook mounts — hooks there are its documented
    // pattern, not a call from a plain function.
    files: ["stories/**/*.tsx"],
    rules: { "react-hooks/rules-of-hooks": "off" },
  },
);
