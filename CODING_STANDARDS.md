# Coding standards

Rules a reviewer checks in a diff. Formatting, lint and types are enforced by `npm run verify`; these are the judgement calls it can't make. Each rule is one line; the doc in brackets holds the why, and where it says more than the line, it holds the full rule.

## UI

- Text areas have a max height.
- Delete is the trashcan icon in the "danger" color.
- Affirmative and save buttons are the primary color, except on a warning-tinted bar (`DocumentDiskNotice.vue`), where primary clashes with the tint.
- Icons come from the vendored Font Awesome set (`src/assets/icons/`), never hand-drawn SVGs (`src/assets/icons/README.md`).
- Controls come from `src/components/ui/`, styled with Tailwind; menus are `popover`, modals a native `<dialog>` with `showModal()` (`renderer.md`).
- Text clears 4.5:1 in both themes: teal text, outlines and spinners use `brand-500`, and `primary` is only a fill under white text; likewise red text uses `danger` and a red fill under white text uses `danger-fill` (`renderer.md`).
- A control that runs an AI tool, and what shows the AI working or what it made, is cobalt (`color="ai"`, `ai-text`, `ai-50`); saving or accepting its output stays primary (`renderer.md`).
- Spacing and alignment use the logical forms (`ms-`, `pe-`, `text-start`, `border-s`, `rounded-e`), not `l`/`r` (`i18n.md`).
- A list whose rows can be deleted marks itself, its rows and its add button with the `data-focus-*` attributes of `composables/deleteFocus.ts`, so focus lands on the neighbour (`renderer.md`).
- Markdown renders through `composables/markdown.ts`, and `ui/MarkdownView.vue` is the only `v-html` (`renderer.md`).

## Text

- UI text in a `<script>` goes through `t` from `src/i18n`; lint only sees templates (`i18n.md`).
- Messages are whole sentences with placeholders, and plurals are message choices (`i18n.md`).
- Dates, numbers, money, lists and sorting go through `src/i18n/format.ts`, never `toLocale*` or `Intl` (`i18n.md`).
- Main's user-facing errors are `AppError` with a catalog key; text main pushes or returns is a `Message` (`i18n.md`).
- Logic keys off a status's `kind`, never its text (`applications.md`).
- AI prompts stay English (`i18n.md`).

## Renderer

- Data reads and writes go through a store; a component calls `window.api` only for the cases `structure.md` lists under `src/store/`.
- Stores call each other only inside actions (`structure.md`).
- A save that writes several rows goes to main as one channel call, one transaction (`data.md`).
- Undo is recorded through a store action's `record` argument and replays through the same actions with `noUndo` (`renderer.md`).
- localStorage goes through `composables/persisted.ts` (`renderer.md`).
- An async read is one `useRequest` state; a busy flag is `useBusy` (`renderer.md`).
- A form's editable shape and its conversions live in `src/drafts/`, as plain modules (`structure.md`).

## Main and data

- An electron call reaches a feature module as a callback for that one call, and the steps around it live in the module, not `ipc.ts` (`structure.md`).
- Handlers list the columns they write, never spreading the payload, and reject a bad constrained value with `AppError` rather than clamping (`data.md`).
- Every foreign id a write sets is checked with `assertLive` in the same transaction (`data.md`).
- Writes run in `writeTransaction` and pass its `tx` down (`data.md`).
- Schema changes follow `db-model-changes.md`.
- Every request to a website goes through `siteFetch` (`renderer.md`).
- Main takes no file path from the renderer: the renderer sends ids or tokens, and main resolves the path (`documents.md`).
- CLIs and bundled tools are spawned directly, never through a shell (`ai.md`).
- A console call's first argument starts with a `[tag]` and never holds user text; a name, path, URL or other tool's output is a later argument, which the log withholds (`structure.md`).
- Timeouts, exit errors and tool lists for AI sessions live in `startAiSession` or the provider, not in features (`ai.md`).

## Tests

- Tests are organized by rule, not by handler (`testing.md`).
- Data is arranged with factories, never the handler under test (`testing.md`).
- Tests use no network, no real `claude`, `codex`, `agy` or `copilot` and no sleeps; the stand-ins are in `testing.md`.
- A lookup table is tested by the rules every entry must follow, not entry by entry (`testing.md`).
- A test is fixed or removed, never `skip`ped to get green (`testing.md`).

## Docs and comments

- Comments are one line where one line will do, and say why rather than what.
- User-facing behavior changes come with a `docs/features.md` entry in the same change, under the next free ID in its section; IDs are never reused or renumbered, and the entry carries its `(sc-NNN)` tag until the work is on `origin/main` (`AGENTS.md`).
- A decision that could reasonably have gone the other way gets a line in its area doc, saying why (`docs/docs.md`).
- A new generated or scratch folder in the repo goes on `UNWATCHED` in the renderer's Vite config (`structure.md`).
