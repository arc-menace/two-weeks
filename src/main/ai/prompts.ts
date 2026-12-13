// Reads the agent instructions in the repo's prompts/ folder. Read fresh on every
// session start, so an edited prompt takes effect without restarting the app.
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { appendTurn, type AiTurnText } from './aiTrace'
import { AppError } from '../handlers/shared'

let promptsFolder: string | null = null

/** Called once by main.ts, which knows where the folder is packaged vs dev. */
export function initPrompts(folder: string) {
    promptsFolder = folder
}

export async function readPrompt(...segments: string[]): Promise<string> {
    if (!promptsFolder) throw new Error('initPrompts() has not been called')
    const file = path.join(promptsFolder, ...segments)
    try {
        return (await readFile(file, 'utf8')).trim()
    } catch {
        throw new AppError('errors.ai.prompts.missing', { file })
    }
}

const PLACEHOLDER = /\{\{(\w+)\}\}/g

/** Replaces each `{{name}}` with its value; unknown names are left as written. */
export function fillPrompt(template: string, values: Record<string, string>): string {
    return template.replace(PLACEHOLDER, (match, name: string) =>
        Object.hasOwn(values, name) ? values[name]! : match,
    )
}

/** fillPrompt for a turn sent to the model, keeping where a value of the user's own words lands. */
export function fillTurn(
    template: string,
    values: Record<string, string | AiTurnText>,
): AiTurnText {
    const turn: AiTurnText = { text: '' }
    let from = 0
    for (const match of template.matchAll(PLACEHOLDER)) {
        appendTurn(turn, template.slice(from, match.index))
        appendTurn(turn, Object.hasOwn(values, match[1]!) ? values[match[1]!]! : match[0])
        from = match.index + match[0].length
    }
    appendTurn(turn, template.slice(from))
    return turn
}
