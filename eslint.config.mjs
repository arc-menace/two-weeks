// Flat config. One file, one array, applied in order — later entries override
// earlier ones for the files they match. `.mjs` because package.json has no
// "type": "module", same reason the vite configs are `.mts`.
//
// eslint-plugin-import is deliberately absent. Its only contribution here was
// `import/no-unresolved` false-positiving on packages that ship an `exports`
// map and no `main` (pinia), and `tsc -b`/`vue-tsc -b` already verify module
// resolution properly in `npm run typecheck`.
import { builtinModules } from 'node:module'
import js from '@eslint/js'
import globals from 'globals'
import tseslint from 'typescript-eslint'
import pluginVue from 'eslint-plugin-vue'
import eslintConfigPrettier from 'eslint-config-prettier/flat'
import vueI18n from '@intlify/eslint-plugin-vue-i18n'
import * as jsoncParser from 'jsonc-eslint-parser'
import vueParser from 'vue-eslint-parser'

// The two layers below main.ts that have to stay importable without an Electron
// runtime, so a test can drive them in plain node. See docs/structure.md.
//
// Globs must reach into subfolders — a bare `src/main/*Handler.ts` matches
// nothing, because `*` does not cross a path separator. That typo once left every
// handler unguarded; `npx eslint --print-config <file>` is the way to check that
// a file is actually covered.
const ELECTRON_FREE = ['src/db/**/*.ts', 'src/main/**/*.ts', 'src/rpc/**/*.ts', 'src/cli/**/*.ts']

// The electron wiring under src/main/; everything else there stays electron-free.
const ELECTRON_WIRING = ['src/main/ipc/ipc.ts', 'src/main/app/**/*.ts']

const NO_ELECTRON_MESSAGE =
    'This layer must stay importable without an Electron runtime. Resolve ' +
    'electron-dependent values in main.ts and pass them in — see the ' +
    'initDb(url)/runMigrations(folder) note in docs/structure.md.'

const NO_ELECTRON = {
    paths: [{ name: 'electron', message: NO_ELECTRON_MESSAGE }],
    patterns: [{ group: ['electron/*'], message: NO_ELECTRON_MESSAGE }],
}

// Code both processes load, and the renderer. tsconfig.web.json would let a node import type-check here.
const NODE_FREE = [
    'src/shared/**/*.ts',
    'src/models/**/*.ts',
    'src/store/**/*.ts',
    'src/composables/**/*.ts',
    'src/drafts/**/*.ts',
    'src/i18n/**/*.ts',
    'src/components/**/*.{ts,vue}',
    'src/pages/**/*.{ts,vue}',
    'src/{renderer,router,scrollbars}.ts',
    'src/App.vue',
]

const NODE_FREE_MESSAGE =
    'Shared and renderer code runs in the browser too. Keep electron, node and ' +
    'the database in src/main and reach them over IPC. See docs/structure.md.'

const NO_NODE = {
    paths: ['electron', ...builtinModules].map((name) => ({ name, message: NODE_FREE_MESSAGE })),
    patterns: [
        {
            group: ['electron/*', 'node:*', 'drizzle-orm', 'drizzle-orm/*', '@libsql/*'],
            message: NODE_FREE_MESSAGE,
        },
    ],
}

// What aiTask.ts wraps: a feature that imports these skips the AI-off check and the task's settings.
const AI_DOOR = {
    regex: '(^|/)(providers|taskPrompts)$',
    importNames: ['startAiSession', 'activeAiProvider', 'taskSystemPrompt'],
    message: 'Start AI work through prepareAiTask() in src/main/ai/aiTask.ts. See docs/ai.md.',
}

// A whole stored column branded as a patch would bring back sc-729's overwrite (docs/renderer.md).
const COLUMN_PATCH_SYNTAX = [
    {
        selector: "CallExpression[callee.name='asColumnPatch']",
        message:
            'Make a settings patch with its builder (resumeValidationPatch, aiPromptsPatch, shortcutsPatch).',
    },
]
const COLUMN_PATCH_MAKERS = [
    'src/shared/aiPrompts.ts',
    'src/shared/resumeValidation.ts',
    'src/shared/shortcuts.ts',
    'src/main/handlers/**/*.ts',
]

const CLOCK_MESSAGE = 'Stamp with now(), nowIso() or nowDate() from src/db/clock.ts (docs/data.md).'
const CLOCK_SYNTAX = [
    { selector: "NewExpression[callee.name='Date']", message: CLOCK_MESSAGE },
    {
        selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']",
        message: CLOCK_MESSAGE,
    },
]

export default tseslint.config(
    // An entry with only `ignores` is the global ignore list (the old .eslintignore).
    {
        ignores: [
            '.vite/**',
            '.e2e/**',
            '.e2e-results/**',
            'out/**',
            'dist/**',
            'coverage/**',
            'drizzle/**',
            'node_modules/**',
            '.claude/worktrees/**',
            '.stryker-tmp/**',
            'reports/**',
            // Dev data, and builds made from the repo's own files (the Safari extension).
            'profiles/**',
            // The site is its own package (VitePress) and is checked by its own build.
            'site/**',
        ],
    },

    js.configs.recommended,
    tseslint.configs.recommended,

    // A leading underscore marks a parameter that exists to document a signature
    // but is deliberately unused — the convention ipc.ts's `(_event, ...args)`
    // already follows. Test doubles need it too: dropping the unused parameters
    // from a stub would also drop the real API's argument types, and with them
    // any `toHaveBeenCalledWith(channel, ...args)` assertion against it.
    {
        files: ['**/*.ts', '**/*.mts'],
        rules: {
            '@typescript-eslint/no-unused-vars': [
                'error',
                {
                    argsIgnorePattern: '^_',
                    varsIgnorePattern: '^_',
                    caughtErrorsIgnorePattern: '^_',
                },
            ],
        },
    },

    // Globals scoped per process rather than declared globally, mirroring the
    // split tsconfig.node.json / tsconfig.web.json enforce. Note that for .ts the
    // real enforcement comes from each project's `lib` — typescript-eslint turns
    // `no-undef` off because TS does it better, so `document` in a node file is
    // caught as an unresolved type, not an undefined global. This still matters
    // for scope analysis and for any plain .js that gets added later.
    {
        files: [
            'src/main.ts',
            'src/preload.ts',
            'src/main/**/*.ts',
            'src/db/**/*.ts',
            'src/shared/**/*.ts',
            'test/main/**/*.ts',
            'test/shared/**/*.ts',
        ],
        languageOptions: { globals: globals.node },
    },
    {
        files: ['config/**/*.{ts,mts}'],
        languageOptions: { globals: globals.node },
    },
    // Electron runs it as it is, unbuilt, so it is CommonJS
    {
        files: ['test/e2e/launcher.cjs'],
        languageOptions: { globals: globals.node },
        rules: { '@typescript-eslint/no-require-imports': 'off' },
    },
    {
        files: [
            'src/renderer.ts',
            'src/store/**/*.ts',
            'src/global.d.ts',
            'test/renderer/**/*.ts',
            '**/*.vue',
        ],
        languageOptions: { globals: globals.browser },
    },

    // The browser extension is plain scripts the browser loads as they are (docs/extension.md).
    {
        files: ['extension/**/*.js'],
        languageOptions: {
            sourceType: 'script',
            globals: { ...globals.browser, ...globals.webextensions },
        },
    },

    // Type-aware rules; the SFCs get them below, once vue-eslint-parser owns them.
    {
        files: ['src/**/*.ts', 'test/**/*.ts'],
        extends: [tseslint.configs.recommendedTypeChecked],
        languageOptions: {
            parserOptions: {
                projectService: true,
                tsconfigRootDir: import.meta.dirname,
            },
        },
    },

    // Vue SFCs: vue-eslint-parser owns the file and hands <script> to the TS parser.
    ...pluginVue.configs['flat/recommended'],
    {
        files: ['**/*.vue'],
        languageOptions: { parserOptions: { parser: tseslint.parser } },
    },
    // <script setup> gets the type-aware rules too (no-floating-promises in an event handler);
    // the shared config sets the TS parser, which must stay vue-eslint-parser's inner parser.
    {
        files: ['src/**/*.vue'],
        extends: [tseslint.configs.recommendedTypeChecked],
        languageOptions: {
            parser: vueParser,
            parserOptions: {
                parser: tseslint.parser,
                projectService: true,
                extraFileExtensions: ['.vue'],
                tsconfigRootDir: import.meta.dirname,
            },
        },
        // typescript-eslint sees another SFC through shims-vue.d.ts, so a template ref's exposed methods are
        // unresolved and these would flag every call on one; vue-tsc checks those types in `typecheck`.
        rules: {
            '@typescript-eslint/no-unsafe-argument': 'off',
            '@typescript-eslint/no-unsafe-assignment': 'off',
            '@typescript-eslint/no-unsafe-call': 'off',
            '@typescript-eslint/no-unsafe-member-access': 'off',
            '@typescript-eslint/no-unsafe-return': 'off',
        },
    },
    // Tests define small stub components side by side; the one-per-file rule is for real SFCs.
    {
        files: ['test/**/*.ts'],
        rules: { 'vue/one-component-per-file': 'off' },
    },

    // UI text goes through the catalog (docs/i18n.md). Props of the kit that carry text count as text.
    {
        files: ['src/**/*.vue'],
        plugins: { '@intlify/vue-i18n': vueI18n },
        settings: {
            'vue-i18n': { localeDir: 'src/i18n/**/en.json', messageSyntaxVersion: '^11.0.0' },
        },
        rules: {
            '@intlify/vue-i18n/no-raw-text': [
                'error',
                {
                    attributes: {
                        '/.+/': [
                            'title',
                            'aria-label',
                            'aria-description',
                            'placeholder',
                            'alt',
                            'label',
                            'hint',
                            'prompt',
                            'confirm-label',
                            'cancel-label',
                            'years-label',
                            'suffix',
                            'empty-text',
                            'disabled-reason',
                            'error',
                        ],
                    },
                    // Punctuation, digits, symbols and keys are the same in every language
                    ignorePattern: '^[\\s\\d\\p{P}\\p{S}×]*$',
                },
            ],
            '@intlify/vue-i18n/no-missing-keys': 'error',
        },
    },
    // The catalog: message syntax (a stray `@`, `{` or `|`) fails lint rather than at render
    {
        files: ['src/i18n/**/*.json'],
        plugins: { '@intlify/vue-i18n': vueI18n },
        languageOptions: { parser: jsoncParser },
        settings: {
            'vue-i18n': { localeDir: 'src/i18n/**/en.json', messageSyntaxVersion: '^11.0.0' },
        },
        rules: {
            '@intlify/vue-i18n/valid-message-syntax': 'error',
            // French puts non-breaking spaces before : ; ! ? and inside its quotes
            'no-irregular-whitespace': 'off',
        },
    },

    // Nothing below main.ts may import electron. Nothing else catches this: the
    // bad import type-checks fine and only fails at runtime, outside Electron,
    // where `require('electron')` resolves to a string and `app` is undefined.
    {
        files: ELECTRON_FREE,
        ignores: ELECTRON_WIRING,
        rules: { 'no-restricted-imports': ['error', NO_ELECTRON] },
    },

    // Electron, node and drizzle in shared or renderer code type-check and only fail in the bundle or at runtime.
    {
        files: NODE_FREE,
        rules: { 'no-restricted-imports': ['error', NO_NODE] },
    },

    // Every AI feature starts through aiTask.ts. One rule per file wins, so this
    // repeats the electron ban for the files it covers.
    {
        files: ['src/main/**/*.ts'],
        ignores: [...ELECTRON_WIRING, 'src/main/ai/aiTask.ts', 'src/main/ai/providers/**/*.ts'],
        rules: {
            'no-restricted-imports': [
                'error',
                { ...NO_ELECTRON, patterns: [...NO_ELECTRON.patterns, AI_DOOR] },
            ],
        },
    },
    {
        files: ELECTRON_WIRING,
        rules: { 'no-restricted-imports': ['error', { patterns: [AI_DOOR] }] },
    },

    // Sync merges by last writer wins, so a handler reading its own wall clock would lose edits to a
    // laptop whose clock runs ahead.
    {
        files: ['src/**/*.ts', 'src/**/*.vue'],
        ignores: COLUMN_PATCH_MAKERS,
        rules: { 'no-restricted-syntax': ['error', ...COLUMN_PATCH_SYNTAX] },
    },
    // After the column patch rule, so it wins here; it repeats that rule for the files it covers.
    {
        files: ['src/main/handlers/**/*.ts'],
        rules: { 'no-restricted-syntax': ['error', ...CLOCK_SYNTAX, ...COLUMN_PATCH_SYNTAX] },
    },

    // Last, so it wins: switches off every rule that would argue with prettier —
    // mostly eslint-plugin-vue's whitespace rules, which are the only formatting
    // rules left now that eslint core dropped its own. Formatting is prettier's
    // job; lint's job is everything that isn't formatting.
    eslintConfigPrettier,
)
