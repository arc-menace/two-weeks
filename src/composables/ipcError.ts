import { tm } from '../i18n'
import { decodeWireMessage } from '../i18n/wire'

// Electron prefixes a rejected invoke's message; the rest is the AppError's key and params (i18n/wire.ts).
export function ipcErrorMessage(err: unknown) {
    const text = (err instanceof Error ? err.message : String(err)).replace(
        /^Error invoking remote method '[^']+': (\w*Error: )?/,
        '',
    )
    const message = decodeWireMessage(text)
    return message ? tm(message) : text
}
