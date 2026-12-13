# Changing a DB Model

Change the schema and the model type first, then run `npm run typecheck` and let it list the call sites.

## Adding a field

1. **Schema** `src/db/schema/<model>.ts`
   - Timestamps are `text()`. `.notNull()` needs a `.default(...)`. A "now" default is `$defaultFn(nowIso)` from `db/clock.ts`, never `new Date()` (docs/data.md).
   - Constrained values get a `check()`. Literals in a CHECK must go through `sql.raw`; a list of allowed values
     is `inList` from `db/checks.ts`. A JSON text column gets `jsonCheck` from the same file.
   - A new foreign key needs its own `index()`.
2. **Shared rules**: if the field has a unit, allowed values, bounds or conversions, put them in
   `src/shared/*.ts` (e.g. `jobListing.ts`) and import them from the schema, handler and renderer.
3. **Model type** `src/models/<model>Models.ts`. `New*` is `Omit`-derived, so the field lands there too. Make
   it optional on `New*` only for a setting with a column default.
4. **Mapper** `src/db/mappers.ts`. Mappers that spread `...row` pick it up; ones that list fields (`mapJobSearch`,
   `mapJobListing`, `mapApplicationTracker`, ...) silently drop it. `Date` fields go through `parseDate`;
   enum-like text gets a CHECK in the schema and reads through `oneOf`, which throws on a value past it
   (naming the column and the row id) rather than rewriting it to a default. JSON text reads through
   `jsonColumn`, which throws the same way on malformed JSON.
5. **Handler** `src/main/handlers/<model>Handler.ts`. Add it to `create`'s `.values()` and `update`'s `.set()`
   (never spread the payload). Validate constrained values before the write with `AppError`, don't clamp. A
   new foreign id gets `assertLive(tx, table, id, label)` in the same transaction.
   A new column pointing at `compensation_table` also needs a parentFk `OWNERSHIP` edge and a partial
   unique index; `assertCompensationUnclaimed` reads its slots off `OWNERSHIP`, so it needs no edit.
6. **Migration**: `npm run db:generate -- --name <snake_case>`, then **read the SQL**. It diffs the whole
   schema, so it picks up every uncommitted schema edit. A new or changed CHECK rebuilds the table; check the
   `INSERT ... SELECT` keeps the data. The app migrates on startup.
7. **Typecheck**: `npm run typecheck` finds every `Create*` caller in `src/store/`, `src/db/seed/` and tests.
8. **Tests** (propose first):
   - Free: `migrations.test.ts` compares every table's columns, indexes, FKs and CHECKs against the schema, so
     a skipped `db:generate` fails there.
   - Worth adding: handler validation on create *and* update (model's suite under `test/main/handlers/`),
     raw-insert CHECK behaviour (`constraints.test.ts`), bad stored values (`mappers.test.ts`), pure rules in
     `test/shared/`.
   - Give the field a default in `test/main/helpers/factories.ts` if it needs one.
9. `npm run format`, then `npm run verify`. Add a `docs/data.md` decision only if the choice could
   reasonably have gone the other way.

## Renaming a field

Same steps. `db:generate` asks whether it's a rename or drop-and-add: choosing wrong discards the data. Expect
to touch factories, mappers, the store and the model's suite.

## Removing a field

Reverse order: handlers and mappers, then the model type, then the schema, then generate. Check `src/store/` and
`.vue` files for reads the type system can't see.

## Adding a model

All of the above, plus:

- `version: versionColumn()` (`src/db/version.ts`) beside the timestamps, unless sync must never send the
  table (`deviceSettings`). `lifecycle.test.ts` fails until it has one. A mapper that spreads the row drops
  it with `withoutVersion`.
- Export the table from `schema/index.ts`, the barrel drizzle-kit reads.
- Relations in `src/db/relations.ts`, the model in `src/models/` (and re-export from `index.ts`), a `map*`.
- Channels in `IpcContract` and `apiChannels` (`src/shared/ipcContract.ts`), a handler file, and one `wrap()`
  line per channel in `src/main/ipc/ipc.ts`.
- Ownership: add each FK to `OWNERSHIP` or `NON_OWNING` in `src/db/ownership.ts`. `ownership.test.ts` fails until
  every FK is in one of them.
- Change announcements (`src/db/changes.ts`): its writes are logged automatically. A table the renderer holds
  whole goes in `CHANGE_TABLES` and `CHANGE_TABLE_OF`, with a store's `applyChanges` re-reading it; any other
  must be owned, through `OWNERSHIP`, by one that is. `tablesWithoutChangeOwner()` lists the misses. A new
  list on a tracker also needs a `TrackerPartKind`, `PART_TABLES` in `applicationTrackerHandler.ts` and
  `PART_KIND_OF`/`PART_KEY` in the application store.
- A `make*` factory, and an entry in `lifecycle.test.ts`'s `ENTITIES` and `purge.test.ts`'s `MAKERS` (each
  fails until every soft-deletable table is listed). `ipc.test.ts` checks channel registration.
