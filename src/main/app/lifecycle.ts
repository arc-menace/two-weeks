// The app's phases from launch to exit. main.ts and the idle quit in headless.ts ask this
// rather than keeping their own flags. Kept free of Electron so the order can be tested.
import type { LastExit } from '../../rpc/paths'

export type ExitReason = LastExit['reason']

export type Phase =
    /** Startup still preparing the data layer; a window asked for now opens once it's done. */
    | { name: 'booting'; windowWanted: boolean }
    | { name: 'running' }
    /** A quit has begun and is writing out history (and, for the idle quit, closing the CLI socket). */
    | { name: 'flushing'; reason: ExitReason }
    /** will-quit is holding the exit for the database close. */
    | { name: 'quitting' }

export type Lifecycle = ReturnType<typeof createLifecycle>

export function createLifecycle(options: { windowWanted: boolean }) {
    let phase: Phase = { name: 'booting', windowWanted: options.windowWanted }

    return {
        phase: (): Readonly<Phase> => phase,

        /** True when the window may open or surface now. While booting, it opens at the end instead. */
        requestWindow(): boolean {
            switch (phase.name) {
                case 'booting':
                    phase.windowWanted = true
                    return false
                case 'running':
                    return true
                // A window opened mid-quit would close again within seconds.
                case 'flushing':
                case 'quitting':
                    return false
            }
        },

        /** Startup is done; true when a window was wanted by then. */
        finishBoot(): boolean {
            if (phase.name !== 'booting') return false
            const { windowWanted } = phase
            phase = { name: 'running' }
            return windowWanted
        },

        /** True for the one quit that starts from running, which owns the history flush. */
        beginQuit(reason: ExitReason): boolean {
            if (phase.name !== 'running') return false
            phase = { name: 'flushing', reason }
            return true
        },

        /** A window kept open stopped the quit, so the next one flushes history again. */
        cancelQuit() {
            if (phase.name === 'flushing') phase = { name: 'running' }
        },

        /** True once will-quit is holding for the database close, whose re-run must pass straight through. */
        isQuitting: (): boolean => phase.name === 'quitting',

        /** The idle quit may start only from running. */
        isRunning: (): boolean => phase.name === 'running',

        /** The exit to record before closing the database, once. Null when booting (a losing
         *  second instance, or a quit mid-migration left to SQLite's replay) or already quitting. */
        finishQuit(): ExitReason | null {
            switch (phase.name) {
                case 'booting':
                case 'quitting':
                    return null
                case 'running':
                    phase = { name: 'quitting' }
                    return 'quit'
                case 'flushing': {
                    const { reason } = phase
                    phase = { name: 'quitting' }
                    return reason
                }
            }
        },
    }
}
