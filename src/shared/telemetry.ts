// What crosses IPC for a renderer error. Same import rules as ipcContract.ts; scrubbing is main's.

/** Where the renderer caught it: a window error, an unhandled rejection, or Vue's error handler. */
export const RENDERER_CRASH_ORIGINS = ['renderer', 'renderer-rejection', 'renderer-vue'] as const
export type RendererCrashOrigin = (typeof RENDERER_CRASH_ORIGINS)[number]

/** The fields of a thrown value a crash report may start from, whatever was thrown. */
export type ErrorParts = { name: string; message: string; stack: string | null }

export function errorParts(error: unknown): ErrorParts {
    if (error instanceof Error) {
        return { name: error.name, message: error.message, stack: error.stack ?? null }
    }
    // A thrown string or object carries no type; its text is scrubbed like a message.
    return { name: 'NonError', message: typeof error === 'string' ? error : '', stack: null }
}
