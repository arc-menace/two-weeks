// Unfiltered on purpose: main owns consent and scrubbing (main/telemetry/), so there is one choke point.
import type { App } from 'vue'
import { errorParts, type RendererCrashOrigin } from '../shared/telemetry'

function report(error: unknown, origin: RendererCrashOrigin) {
    try {
        // A report that fails must not raise an error of its own to report.
        window.api.captureRendererError(errorParts(error), origin).catch(() => undefined)
    } catch {
        // No preload (the component harness): nothing to report to.
    }
}

export function reportRendererErrors(app: App) {
    window.addEventListener('error', (event) => report(event.error ?? event.message, 'renderer'))
    window.addEventListener('unhandledrejection', (event) =>
        report(event.reason, 'renderer-rejection'),
    )
    app.config.errorHandler = (err) => {
        // Vue only logs an error itself when there's no handler; this keeps it in the console and main.log.
        console.error('[vue] uncaught:', err)
        report(err, 'renderer-vue')
    }
}
