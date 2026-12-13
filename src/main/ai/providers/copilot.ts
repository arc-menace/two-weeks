// The GitHub Copilot CLI as an AiProvider. It takes no system prompt over ACP, so each
// session's temp folder holds its own COPILOT_HOME with a custom agent: the prompt as its
// body and no tools. That home also keeps the session's history out of the user's
// ~/.copilot. Removed when the CLI exits.
import { execFile } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { promisify } from 'node:util'
import { CopilotSession, findCopilot } from '../copilotCli'
import { cliText, type AiProvider, type AiSession } from '../provider'
import { startInScratchDir } from './scratchDir'
import { AppError } from '../../handlers/shared'
import type { AiModelInfo } from '../../../shared/ai'

// The CLI's signed-out text was never seen (docs/ai-providers.md); copilotCli.ts marks ACP's
// auth-required code "Authentication required".
const AUTH_ERROR =
    /not (signed|logged) in|copilot login|unauthori[sz]ed|authenticat|\b401\b|credentials/i

export const COPILOT_NOT_FOUND = 'errors.ai.copilot.notFound'

const AGENT = 'two-weeks'
const VERSION_TIMEOUT_MS = 5000

// The CLI has no model listing, and plans without model choice (Free) refuse every model but
// Auto, which also takes no effort level (tried with 1.0.121, docs/ai-providers.md).
const AUTO = 'auto'
// Auto may pick a small model, so it gets the same warning as one.
const MODELS: AiModelInfo[] = [{ id: AUTO, label: 'Auto', supportsEffort: false, limited: true }]

// A web session's agent lists no tools, so it gets what --available-tools leaves: web_fetch alone.
function agentFile(systemPrompt: string, webFetch: boolean) {
    return [
        '---',
        `name: ${AGENT}`,
        webFetch
            ? 'description: A conversation that may fetch web pages.'
            : 'description: A conversation with no tools.',
        ...(webFetch ? [] : ['tools: []']),
        '---',
        systemPrompt,
        '',
    ].join('\n')
}

export const copilotProvider: AiProvider = {
    id: 'copilot',
    label: 'GitHub Copilot',
    installUrl: 'https://github.com/features/copilot/cli',
    // Web is web_fetch alone (no search), untried; no folder tools, as nothing shows its file tools stay in one folder.
    capabilities: {
        effort: false,
        webTools: true,
        webToolsOnly: false,
        folderTools: false,
        toolFreeRun: true,
        // Auto reported 272K and 922K windows when tried; 128K leaves room for a smaller pick.
        maxContextTokens: 128_000,
    },
    defaultModel: AUTO,
    smallModel: AUTO,
    writingModel: AUTO,

    async detect() {
        const command = await findCopilot()
        if (!command) return { installed: false, version: null }
        try {
            const { stdout } = await promisify(execFile)(
                command.command,
                [...command.prefixArgs, '--version'],
                { timeout: VERSION_TIMEOUT_MS, windowsHide: true, env: command.env },
            )
            // "GitHub Copilot CLI 1.0.121."
            return { installed: true, version: /\d+(\.\d+)+/.exec(stdout)?.[0] ?? null }
        } catch {
            return { installed: true, version: null }
        }
    },

    models: () => Promise.resolve(MODELS.map((m) => ({ ...m }))),

    async startSession(options, handlers): Promise<AiSession> {
        const command = await findCopilot()
        if (!command) throw new AppError(COPILOT_NOT_FOUND)
        return startInScratchDir(handlers, async (workDir, wrapped) => {
            const home = path.join(workDir, 'home')
            const cwd = path.join(workDir, 'work')
            await mkdir(path.join(home, 'agents'), { recursive: true })
            await mkdir(cwd)
            await writeFile(
                path.join(home, 'agents', `${AGENT}.md`),
                agentFile(options.systemPrompt, options.tools === 'web'),
                'utf8',
            )
            return new CopilotSession(
                command,
                {
                    model: options.model,
                    agent: AGENT,
                    home,
                    cwd,
                    webFetch: options.tools === 'web',
                },
                wrapped,
            )
        })
    },

    describeError(message, retry, worded) {
        if (message && AUTH_ERROR.test(message)) {
            return { key: `errors.ai.copilot.signedOut.${retry}` }
        }
        if (worded) return worded
        return message === null ? { key: 'errors.ai.provider.modelError' } : cliText(message)
    },
}
