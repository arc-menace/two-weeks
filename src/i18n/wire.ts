// How a translatable error crosses IPC. Electron keeps only a rejected invoke's message, so the key rides in it.
import { hasMessage, type Message } from './messages'

const PREFIX = 'i18n:'

export const encodeWireMessage = (message: Message) => PREFIX + JSON.stringify(message)

/** The message `encodeWireMessage` wrote, or null for any other text. */
export function decodeWireMessage(text: string): Message | null {
    if (!text.startsWith(PREFIX)) return null
    try {
        const parsed = JSON.parse(text.slice(PREFIX.length)) as Partial<Message>
        if (typeof parsed.key === 'string' && hasMessage(parsed.key)) return parsed as Message
    } catch {
        // Falls through: text that only looks encoded is shown as it is
    }
    return null
}
