// The Claude Code CLI as an AiProvider. Each session gets a temp directory holding the
// system prompt file, removed when the CLI exits, which is also its cwd unless it may
// read a folder: then that folder is.
import { execFile } from 'node:child_process'
import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import { promisify } from 'node:util'
import { ClaudeSession, findClaude } from '../claudeCli'
import { claudeSignedIn, startClaudeSignIn } from '../claudeAuth'
import { cliText, type AiProvider, type AiSession } from '../provider'
import { startInScratchDir } from './scratchDir'
import { AppError } from '../../handlers/shared'
import type { AiModelInfo } from '../../../shared/ai'

// "Failed to authenticate" is how the CLI reports an OAuth login that expired and couldn't refresh.
const AUTH_ERROR =
    /authentication_error|failed to authenticate|\b401\b|\/login|not logged in|invalid api key/i

export const CLAUDE_NOT_FOUND = 'errors.ai.claude.notFound'

// The CLI's family aliases, which run that family's latest model, so a release
// needs no change here. Least to most capable.
const MODELS: AiModelInfo[] = [
    // Can think past a task's timeout on one listing, and skips the tagged reply format.
    { id: 'haiku', label: 'Haiku', supportsEffort: false, limited: true },
    { id: 'sonnet', label: 'Sonnet', supportsEffort: true },
    { id: 'opus', label: 'Opus', supportsEffort: true },
]

const VERSION_TIMEOUT_MS = 5000

export const claudeProvider: AiProvider = {
    id: 'claude',
    label: 'Claude Code',
    installUrl: 'https://claude.com/product/claude-code',
    capabilities: {
        effort: true,
        webTools: true,
        webToolsOnly: true,
        folderTools: true,
        toolFreeRun: true,
        maxContextTokens: 200_000,
    },
    defaultModel: 'sonnet',
    smallModel: 'haiku',
    writingModel: 'opus',

    async detect() {
        const command = await findClaude()
        if (!command) return { installed: false, version: null }
        try {
            const { stdout } = await promisify(execFile)(
                command.command,
                [...command.prefixArgs, '--version'],
                { timeout: VERSION_TIMEOUT_MS, windowsHide: true, env: command.env },
            )
            return { installed: true, version: stdout.trim().split(/\s/)[0] || null }
        } catch {
            return { installed: true, version: null }
        }
    },

    async signedIn() {
        const command = await findClaude()
        return command ? claudeSignedIn(command) : null
    },

    async signIn() {
        const command = await findClaude()
        if (!command) throw new AppError(CLAUDE_NOT_FOUND)
        return startClaudeSignIn(command)
    },

    models: () => Promise.resolve(MODELS.map((m) => ({ ...m }))),

    async startSession(options, handlers): Promise<AiSession> {
        const command = await findClaude()
        if (!command) throw new AppError(CLAUDE_NOT_FOUND)
        return startInScratchDir(handlers, async (workDir, wrapped) => {
            // A file argument is safer than a long one on Windows.
            const systemPromptFile = path.join(workDir, 'system-prompt.md')
            await writeFile(systemPromptFile, `${options.systemPrompt}\n`, 'utf8')
            return new ClaudeSession(
                command,
                {
                    model: options.model,
                    effort: options.effort,
                    systemPromptFile,
                    cwd: typeof options.tools === 'object' ? options.tools.folder : workDir,
                    webTools: options.tools === 'web',
                    readTools: typeof options.tools === 'object',
                },
                wrapped,
            )
        })
    },

    isSignInError: (message) => AUTH_ERROR.test(message),

    describeError(message, retry, worded) {
        if (message && AUTH_ERROR.test(message))
            return { key: `errors.ai.claude.signedOut.${retry}` }
        if (worded) return worded
        if (message === null) return { key: 'errors.ai.provider.modelError' }
        const api = /^API Error: ([\s\S]*)$/.exec(message)
        return api
            ? { key: 'errors.ai.claude.apiError', params: { detail: api[1]! } }
            : cliText(message)
    },
}
