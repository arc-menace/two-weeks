// A cover letter's signature (sc-792): its front matter keys as the Details panel reads and
// writes them. two-weeks.lua places it in the letter and checks the values.
import { scalar } from './documentStarters'

export const SIGNATURE_KEYS = [
    'signature-font',
    'signature-text',
    'signature-image',
    'signature-size',
] as const

/** The handwriting fonts that ship with the app, for signing with a typed name. */
export const SIGNATURE_FONTS = [
    'Herr Von Muellerhoff',
    'Mrs Saint Delafield',
    'Sacramento',
    'Homemade Apple',
] as const

export const SIGNATURE_SIZES = ['small', 'medium', 'large'] as const
export type SignatureSize = (typeof SIGNATURE_SIZES)[number]
/** What two-weeks.lua uses with no `signature-size`. */
export const DEFAULT_SIGNATURE_SIZE: SignatureSize = 'medium'

/** Image types typst reads that people save signatures as. */
export const SIGNATURE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp'] as const
export const MAX_SIGNATURE_BYTES = 5 * 1024 * 1024

/** A signature image as the app names it in a letter's folder: `signature.png`, `signature-2.png`. */
export const isSignatureFile = (name: string) =>
    /^signature(?:-\d+)?\.(?:png|jpe?g|webp)$/i.test(name)

/** A signature kept for any letter, by its file name in the signatures folder. */
export type SavedSignature = {
    name: string
    bytes: Uint8Array
    /** The letter asked about is signed with it. */
    used: boolean
}

export type Signature = {
    font: string
    /** What a font signs, when it isn't the letter's `name`. */
    text: string
    image: string
    size: SignatureSize
}

const text = (value: unknown) =>
    typeof value === 'string' || typeof value === 'number' ? String(value).trim() : ''

export function readSignature(data: Record<string, unknown> | null): Signature {
    const size = text(data?.['signature-size']).toLowerCase()
    return {
        font: text(data?.['signature-font']),
        text: text(data?.['signature-text']),
        image: text(data?.['signature-image']),
        size: SIGNATURE_SIZES.find((s) => s === size) ?? DEFAULT_SIGNATURE_SIZE,
    }
}

/** Front matter entries for `next`; the font and its text go when there is an image, and all of it with neither. */
export function signatureEntries({ font, text, image, size }: Signature): [string, string[]][] {
    const signed = !!(font || image)
    const line = (key: string, value: string): [string, string[]] => [
        key,
        value ? [`${key}: ${scalar(value)}`] : [],
    ]
    return [
        line('signature-font', image ? '' : font),
        line('signature-text', image || !font ? '' : text),
        line('signature-image', image),
        line('signature-size', signed && size !== DEFAULT_SIGNATURE_SIZE ? size : ''),
    ]
}

/**
 * Where a cover letter's closer goes: "Sincerely,", the signature and the name. Apart from
 * `SIGNATURE_KEYS`, since it says nothing about the sender and so stays in an exported template.
 */
export const CLOSING_KEY = 'closing-position'
export const CLOSING_POSITIONS = ['below-text', 'bottom-left', 'bottom-right'] as const
export type ClosingPosition = (typeof CLOSING_POSITIONS)[number]
/** What two-weeks.lua does with no `closing-position`. */
const DEFAULT_CLOSING_POSITION: ClosingPosition = 'below-text'

export function readClosing(data: Record<string, unknown> | null): ClosingPosition {
    const position = text(data?.[CLOSING_KEY]).toLowerCase()
    return CLOSING_POSITIONS.find((p) => p === position) ?? DEFAULT_CLOSING_POSITION
}

export const closingEntry = (position: ClosingPosition): [string, string[]] => [
    CLOSING_KEY,
    position === DEFAULT_CLOSING_POSITION ? [] : [`${CLOSING_KEY}: ${position}`],
]
