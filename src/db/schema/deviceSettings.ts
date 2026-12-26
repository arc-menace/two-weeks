import { nowIso } from '../clock'
import { sqliteTable, text, integer, check, index } from 'drizzle-orm/sqlite-core'
import { sql } from 'drizzle-orm'
import { inList, jsonCheck } from '../checks'
import { jobSearchTable } from './jobSearch'
import {
    AI_EFFORTS,
    DEFAULT_AI_EFFORT,
    DEFAULT_AI_PROVIDER,
    DEFAULT_RESUME_AI_EFFORT,
} from '../../shared/ai'
import { THEMES } from '../../models/userModels'
import {
    DEFAULT_LOCAL_AI_CONTEXT,
    DEFAULT_LOCAL_AI_STALL_MINUTES,
    LOCAL_AI_CONTEXT_UNIT,
    MAX_LOCAL_AI_CONTEXT_K,
    MAX_LOCAL_AI_STALL_MINUTES,
    MIN_LOCAL_AI_CONTEXT_K,
    MIN_LOCAL_AI_STALL_MINUTES,
} from '../../shared/localAi'

/** Pinned like `USER_ID`, so create can upsert onto it and a second row is impossible. */
export const DEVICE_SETTINGS_ID = 'singleton'

/**
 * What belongs to this machine rather than the user: local paths, the window's search,
 * the AI provider installed here and the look. Cloud sync must never send this row.
 */
export const deviceSettingsTable = sqliteTable(
    'deviceSettings_table',
    {
        id: text()
            .$defaultFn(() => DEVICE_SETTINGS_ID)
            .primaryKey(),
        objectCreated: text().notNull().$defaultFn(nowIso), //datetime
        objectUpdated: text(), //datetime

        //Here, not on user: consent given on one machine says nothing about another (docs/telemetry.md).
        telemetryEnabled: integer({ mode: 'boolean' }).notNull().default(false),
        //Timed checks for a newer release (sc-134); a check the user asks for runs either way. Per
        //device, as it's this machine's request to GitHub.
        updateChecksEnabled: integer({ mode: 'boolean' }).notNull().default(true),

        //AI features are opt-in and off until asked for. Off hides their UI
        //outright rather than showing it disabled.
        aiFeaturesEnabled: integer({ mode: 'boolean' }).notNull().default(false),
        //Web-searching AI tasks are a second opt-in: AI on doesn't mean AI online (docs/ai.md).
        aiWebSearchEnabled: integer({ mode: 'boolean' }).notNull().default(false),
        //The AI provider every AI feature runs on (main/ai/providers/).
        aiProvider: text().notNull().default(DEFAULT_AI_PROVIDER),
        //The provider's model id for the imports' AI help. Null
        //means the provider's default, as does an id the provider no longer offers.
        aiModel: text(),
        //One of shared/ai.ts's AI_EFFORTS.
        aiEffort: text().notNull().default(DEFAULT_AI_EFFORT),
        //The model "Read with AI" on a listing uses. Null means the provider's small model.
        listingAiModel: text(),
        //Company research's model and thinking level. Null model means the provider's small model.
        researchAiModel: text(),
        researchAiEffort: text().notNull().default(DEFAULT_AI_EFFORT),
        //The work experience interview's model and thinking level. Null model means the provider's default.
        interviewAiModel: text(),
        interviewAiEffort: text().notNull().default(DEFAULT_AI_EFFORT),
        //The resume chat's model and thinking level. Null model means the provider's writing model.
        resumeAiModel: text(),
        resumeAiEffort: text().notNull().default(DEFAULT_RESUME_AI_EFFORT),
        //The resume chat holds its edits for review instead of writing them (sc-291).
        resumeAiReview: integer({ mode: 'boolean' }).notNull().default(true),
        //The local model server's base url, loopback only (shared/localAi.ts). Null means Ollama's default.
        localAiUrl: text(),
        //Ollama's num_ctx, sent with every request; a whole number of K, as isLocalAiContextSize.
        localAiContextTokens: integer().notNull().default(DEFAULT_LOCAL_AI_CONTEXT),
        //Silence before a local model's turn ends as stalled; local models have no fixed time limit.
        localAiStallMinutes: integer().notNull().default(DEFAULT_LOCAL_AI_STALL_MINUTES),

        //'light' | 'dark'. Null means the user has not overridden anything and
        //the app should follow the OS's own light/dark setting.
        theme: text(),

        //The UI language, one of i18n's SUPPORTED_LOCALES. Null means the user never picked one, which
        //shows English. No CHECK: the list grows with each translation, and a CHECK rebuilds the table.
        language: text(),

        //The search new applications go into and the applications page and
        //dashboard show. Null falls back to the newest open search.
        activeJobSearchId: text().references(() => jobSearchTable.id),

        //JSON object of action id -> binding, only where the user changed the
        //default. See shared/shortcuts.ts.
        keyboardShortcuts: text().notNull().default('{}'),

        //Absolute path of the primary resume folder, where the app creates documents. Null
        //means the default, Documents/two weeks. See main/documents/.
        resumeFolder: text(),

        //JSON array of absolute paths: the other resume folders (sc-372), in the order added.
        otherResumeFolders: text().notNull().default('[]'),
    },
    (t) => [
        // sql.raw so the id is a DDL literal; a bind parameter can't sit in a CHECK.
        check(
            'deviceSettings_table_singleton',
            sql`${t.id} = ${sql.raw(`'${DEVICE_SETTINGS_ID}'`)}`,
        ),
        check('deviceSettings_aiEffort', sql`${t.aiEffort} in (${inList(AI_EFFORTS)})`),
        check(
            'deviceSettings_researchAiEffort',
            sql`${t.researchAiEffort} in (${inList(AI_EFFORTS)})`,
        ),
        check(
            'deviceSettings_interviewAiEffort',
            sql`${t.interviewAiEffort} in (${inList(AI_EFFORTS)})`,
        ),
        check('deviceSettings_resumeAiEffort', sql`${t.resumeAiEffort} in (${inList(AI_EFFORTS)})`),
        check(
            'deviceSettings_localAiContextTokens',
            sql`${t.localAiContextTokens} between ${sql.raw(String(MIN_LOCAL_AI_CONTEXT_K * LOCAL_AI_CONTEXT_UNIT))} and ${sql.raw(String(MAX_LOCAL_AI_CONTEXT_K * LOCAL_AI_CONTEXT_UNIT))} and ${t.localAiContextTokens} % ${sql.raw(String(LOCAL_AI_CONTEXT_UNIT))} = 0`,
        ),
        check(
            'deviceSettings_localAiStallMinutes',
            sql`${t.localAiStallMinutes} between ${sql.raw(String(MIN_LOCAL_AI_STALL_MINUTES))} and ${sql.raw(String(MAX_LOCAL_AI_STALL_MINUTES))}`,
        ),
        check('deviceSettings_theme', sql`${t.theme} is null or ${t.theme} in (${inList(THEMES)})`),
        jsonCheck('deviceSettings_keyboardShortcuts', t.keyboardShortcuts),
        jsonCheck('deviceSettings_otherResumeFolders', t.otherResumeFolders),
        // SQLite does not index foreign keys automatically.
        index('deviceSettings_activeJobSearchId_idx').on(t.activeJobSearchId),
    ],
)
