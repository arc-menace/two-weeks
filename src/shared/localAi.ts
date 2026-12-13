// The local model server's settings (sc-121): where it is, how much context to ask for and how
// long it may stay quiet. Shared by the schema, the handler, the provider and Settings.

/** The local provider's id in the registry, for Settings to know it by. */
export const LOCAL_AI_PROVIDER = 'local'

/** Ollama's own default; null in the settings row means this. */
export const DEFAULT_LOCAL_AI_URL = 'http://localhost:11434'

/**
 * Ollama's `num_ctx`, a whole number of K (1024 tokens) in this range. Its own default is 4K below 24 GiB
 * of VRAM, and under 32K most tasks don't fit: the shared writing rules alone are ~3.6K tokens, and resume
 * chat's prompt is ~10K before the resume. The top is the largest context local models offer.
 */
export const LOCAL_AI_CONTEXT_UNIT = 1024
export const MIN_LOCAL_AI_CONTEXT_K = 32
export const MAX_LOCAL_AI_CONTEXT_K = 1024
/** The sizes Settings lists; any other in range is a custom one. */
export const LOCAL_AI_CONTEXT_SIZES = [32_768, 65_536, 131_072] as const
export const DEFAULT_LOCAL_AI_CONTEXT = 32_768

/** Minutes of silence before a local model's turn ends as stalled; a cold load counts as silence. */
export const MIN_LOCAL_AI_STALL_MINUTES = 1
export const MAX_LOCAL_AI_STALL_MINUTES = 30
export const DEFAULT_LOCAL_AI_STALL_MINUTES = 3

/** A context size in tokens: a whole number of K from the min to the max. */
export function isLocalAiContextSize(value: unknown): value is number {
    return (
        Number.isInteger(value) &&
        (value as number) % LOCAL_AI_CONTEXT_UNIT === 0 &&
        (value as number) >= MIN_LOCAL_AI_CONTEXT_K * LOCAL_AI_CONTEXT_UNIT &&
        (value as number) <= MAX_LOCAL_AI_CONTEXT_K * LOCAL_AI_CONTEXT_UNIT
    )
}

export function isLocalAiStallMinutes(value: unknown): value is number {
    return (
        Number.isInteger(value) &&
        (value as number) >= MIN_LOCAL_AI_STALL_MINUTES &&
        (value as number) <= MAX_LOCAL_AI_STALL_MINUTES
    )
}

const IPV4_LOOPBACK = /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/

/**
 * An http(s) url on this machine, so the local provider can't be pointed at a remote host and
 * send the user's journal there. The URL parser has already folded `127.1` and the like into
 * dotted form.
 */
export function isLoopbackUrl(value: string): boolean {
    let url: URL
    try {
        url = new URL(value)
    } catch {
        return false
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return false
    if (url.username || url.password) return false
    return (
        url.hostname === 'localhost' || url.hostname === '[::1]' || IPV4_LOOPBACK.test(url.hostname)
    )
}

/** The server's base, without a trailing slash or `/v1`, so either way of writing it works. */
export function localAiBase(value: string): string {
    const url = new URL(value)
    url.search = ''
    url.hash = ''
    return url.href.replace(/\/+$/, '').replace(/\/v1$/, '')
}
