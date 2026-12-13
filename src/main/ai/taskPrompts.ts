// Builds each AI task's system prompt from the app's files and the user's notes or
// own prompt (sc-114). Apart from prompts.ts so tests that wrap readPrompt see these reads.
import type { User } from '../../models'
import {
    AI_PROMPT_TASKS,
    aiPromptTask,
    assembleSystemPrompt,
    type AiPromptTaskId,
    type AppPrompts,
} from '../../shared/aiPrompts'
import { GetUser } from '../handlers/userHandler'
import { readPrompt } from './prompts'
import { taskGuide } from './resumeGuide'

/** Shared by every task and never replaceable, so an own prompt can't drop them (sc-231). */
const SHARED_FOLDER = 'shared'

/**
 * `skip` leaves out instruction files this session doesn't use (the interview's
 * review.md on a new job), whether the app's or the user's.
 */
export async function taskSystemPrompt(
    id: AiPromptTaskId,
    user: Pick<User, 'aiPrompts'> | null | undefined,
    skip: readonly string[] = [],
): Promise<string> {
    const task = aiPromptTask(id)
    const files = task.parts.map((p) => p.file).filter((f) => !skip.includes(f))
    const [format, canary, input, rules, ...texts] = await Promise.all([
        readPrompt(task.folder, task.format),
        readPrompt(SHARED_FOLDER, 'canary.md'),
        readPrompt(SHARED_FOLDER, 'tagged-input.md'),
        task.writingRules ? readPrompt(SHARED_FOLDER, 'writing-rules.md') : '',
        ...files.map((file) => readPrompt(task.folder, file)),
    ])
    return assembleSystemPrompt(
        files.map((file, i) => ({ file, text: texts[i]! })),
        format,
        user?.aiPrompts?.[id],
        { rules, guide: taskGuide(id), input, canary },
    )
}

/** Every task's app instructions, for Settings to copy and compare against. */
export async function GetAppPrompts(): Promise<AppPrompts> {
    const entries = await Promise.all(
        AI_PROMPT_TASKS.map(async (task) => {
            const texts = await Promise.all(task.parts.map((p) => readPrompt(task.folder, p.file)))
            return [task.id, Object.fromEntries(task.parts.map((p, i) => [p.file, texts[i]!]))]
        }),
    )
    return Object.fromEntries(entries) as AppPrompts
}

/** Every part, the interview's review.md too, since it starts no one session (sc-745). */
export async function GetSystemPrompt(
    id: AiPromptTaskId,
    withUserSettings: boolean,
): Promise<string> {
    return taskSystemPrompt(id, withUserSettings ? await GetUser() : null)
}
