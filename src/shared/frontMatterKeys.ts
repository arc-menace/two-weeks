// Front matter keys the app or the style contract reads itself, so a style can't
// declare them and the editor never calls them unused (sc-416).
// `RESERVED_KEYS` in styleSettings.ts holds the same list but `job-title` until the
// style settings work there lands; then it imports this one.
import { MAX_PAGES_KEY } from './resumeValidation'
import { CLOSING_KEY, SIGNATURE_KEYS } from './signature'

export const APP_KEYS: ReadonlySet<string> = new Set([
    'id',
    'kind',
    'template',
    'template-name',
    'forkedFrom',
    'name',
    'email',
    'phone',
    'location',
    'links',
    'contact',
    'date',
    'recipient',
    'recipient-title',
    'company',
    // An application's details write it for the letter and the AI tools.
    'job-title',
    'address',
    ...SIGNATURE_KEYS,
    CLOSING_KEY,
    'body',
    MAX_PAGES_KEY,
])
