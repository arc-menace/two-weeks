// `prompts`: each AI task's system prompt, and the notes and own prompt Settings
// edits for it (sc-114, sc-745).
import {
    AI_PROMPT_TASKS,
    EMPTY_PROMPT_SETTING,
    aiPromptsPatch,
    changedAppParts,
    type AiPromptSetting,
    type AiPromptTask,
    type AiPromptTaskId,
    type CustomPromptPart,
} from '../../shared/aiPrompts'
import type { Connection } from '../connection'
import { table } from '../format'
import { currentUser } from '../lookup'
import {
    textFileValue,
    usageError,
    type Command,
    type Options,
    type Output,
    type Values,
} from '../spec'

const TASK_IDS = AI_PROMPT_TASKS.map((t) => t.id)

function taskNamed(given: string): AiPromptTask {
    const task = AI_PROMPT_TASKS.find((t) => t.id === given.trim().toLowerCase())
    if (!task) usageError(`Unknown AI task "${given}". Tasks: ${TASK_IDS.join(', ')}`)
    return task
}

/** Settings' row summary, in the CLI's words. */
function summaryOf(setting: AiPromptSetting): string {
    const notes = setting.notes.trim() !== ''
    if (setting.custom) return notes ? 'own prompt, notes' : 'own prompt'
    return notes ? 'notes' : ''
}

async function settingOf(app: Connection, id: AiPromptTaskId) {
    return (await currentUser(app)).aiPrompts?.[id] ?? EMPTY_PROMPT_SETTING
}

/** Writes only what changed in this task, so a change made in the window meanwhile survives (sc-729). */
async function write(
    app: Connection,
    id: AiPromptTaskId,
    before: AiPromptSetting,
    after: AiPromptSetting,
) {
    const patch = aiPromptsPatch(id, before, after)
    const user = patch
        ? await app.call('user:update', { aiPrompts: patch })
        : await currentUser(app)
    return user.aiPrompts?.[id] ?? EMPTY_PROMPT_SETTING
}

export async function listPrompts(app: Connection): Promise<Output> {
    const [user, appPrompts] = await Promise.all([currentUser(app), app.call('ai:appPrompts')])
    const rows = AI_PROMPT_TASKS.map((task) => {
        const setting = user.aiPrompts?.[task.id] ?? EMPTY_PROMPT_SETTING
        const appChanged = changedAppParts(setting, appPrompts[task.id])
        const changed = [
            summaryOf(setting),
            appChanged.length ? "app's prompt changed since copied" : '',
        ]
        return {
            task: task.id,
            name: task.label,
            parts: task.parts.map((p) => p.file),
            notes: setting.notes,
            custom: setting.custom,
            appChanged,
            changed: changed.filter(Boolean).join('; '),
        }
    })
    return {
        data: rows,
        text: table(
            ['TASK', 'NAME', 'CHANGED'],
            rows.map((r) => [r.task, r.name, r.changed]),
            [2],
        ),
    }
}

export async function showPrompt(
    app: Connection,
    given: string,
    withUserSettings: boolean,
): Promise<Output> {
    const task = taskNamed(given)
    const prompt = await app.call('ai:systemPrompt', task.id, withUserSettings)
    return { data: { task: task.id, prompt }, text: prompt }
}

/** `--text` or `--file`, one of them; undefined when neither is given. */
async function givenText(values: Values): Promise<string | undefined> {
    if (values.text !== undefined && values.file !== undefined)
        usageError('Give --text or --file, not both')
    if (values.file !== undefined) return (await textFileValue(values, 'file')) ?? ''
    if (values.text === undefined) return undefined
    if (typeof values.text !== 'string') usageError('--text takes a value')
    return values.text.trim()
}

export async function setOwnPrompt(
    app: Connection,
    given: string,
    values: Values,
): Promise<Output> {
    const task = taskNamed(given)
    const file = partNamed(task, values.part)
    const text = await givenText(values)
    if (!text) usageError('Give the prompt with --text <text> or --file <path|->')
    const [before, appPrompts] = await Promise.all([
        settingOf(app, task.id),
        app.call('ai:appPrompts'),
    ])
    const appTexts = appPrompts[task.id]
    // As turning on "Use my own prompt" does: a part without a copy yet starts as the app's.
    const parts: Record<string, CustomPromptPart> = {}
    for (const [name, appText] of Object.entries(appTexts))
        parts[name] = before.parts[name] ?? { text: appText, base: appText }
    parts[file] = { text, base: appTexts[file]! }
    const after = await write(app, task.id, before, { ...before, custom: true, parts })
    return {
        data: { task: task.id, ...after },
        text: `${task.id} now runs with your own ${file}`,
    }
}

/** `--part`: an instruction file, with or without `.md`; the task's first when not given. */
function partNamed(task: AiPromptTask, value: Values[string]): string {
    if (value === undefined) return task.parts[0].file
    const files = task.parts.map((p) => p.file)
    const name = typeof value === 'string' ? value.trim().toLowerCase() : ''
    const file = files.find((f) => f === name || f === `${name}.md`)
    if (!file) usageError(`--part must be one of: ${files.join(', ')}`)
    return file
}

export async function setNotes(app: Connection, given: string, values: Values): Promise<Output> {
    const task = taskNamed(given)
    const text = await givenText(values)
    if (text === undefined)
        usageError('Give the notes with --text <text> or --file <path|->; --text "" clears them')
    // Refused rather than ignored, so an agent appending an empty string learns nothing was added.
    if (values.append && !text) usageError('--append needs text to add')
    const before = await settingOf(app, task.id)
    const notes = values.append && before.notes.trim() ? `${before.notes.trim()}\n\n${text}` : text
    const after = await write(app, task.id, before, { ...before, notes })
    return {
        data: { task: task.id, ...after },
        text: after.notes.trim() ? `Saved ${task.id}'s notes` : `Cleared ${task.id}'s notes`,
    }
}

export async function resetPrompt(app: Connection, given: string): Promise<Output> {
    const task = taskNamed(given)
    const before = await settingOf(app, task.id)
    // As switching "Use my own prompt" off: the copy is kept, so `prompts set` or the switch brings it back.
    const after = await write(app, task.id, before, { ...before, custom: false })
    return {
        data: { task: task.id, ...after },
        text: `${task.id} runs with the app's prompt${after.notes.trim() ? ' and your notes' : ''}`,
    }
}

const TEXT: Options = { text: { type: 'string' }, file: { type: 'string' } }
const TEXT_HELP = '--text <text> | --file <path|->'
const TASKS_HELP = `Tasks: ${TASK_IDS.join(', ')}`

export const commands: Command[] = [
    {
        usage: 'prompts list',
        summary: 'Each AI task, and whether it has notes or your own prompt',
        run: (app) => listPrompts(app),
    },
    {
        usage: 'prompts app <task>',
        summary: "The app's own system prompt for a task, without your notes or own prompt",
        help: TASKS_HELP,
        run: (app, [task]) => showPrompt(app, task!, false),
    },
    {
        usage: 'prompts show <task>',
        summary: 'The system prompt a task runs with now, your own prompt and notes included',
        help: TASKS_HELP,
        run: (app, [task]) => showPrompt(app, task!, true),
    },
    {
        usage: 'prompts set <task>',
        summary: "Run a task with your own instructions in place of the app's",
        help: `${TEXT_HELP}  --part <file> (the interview's review.md; default its first)\n${TASKS_HELP}`,
        options: { ...TEXT, part: { type: 'string' } },
        run: (app, [task], v) => setOwnPrompt(app, task!, v),
    },
    {
        usage: 'prompts notes <task>',
        summary: "Set the notes added after a task's instructions; empty clears them",
        help: `${TEXT_HELP}  --append (after the notes it has)\n${TASKS_HELP}`,
        options: { ...TEXT, append: { type: 'boolean' } },
        run: (app, [task], v) => setNotes(app, task!, v),
    },
    {
        usage: 'prompts reset <task>',
        summary: "Go back to the app's prompt; your notes and a copy of your own are kept",
        help: TASKS_HELP,
        run: (app, [task]) => resetPrompt(app, task!),
    },
]
