// `journal profile` and `journal notes`: columns on the user, each command writing only its own.
import type { User } from '../../../models'
import { profileChanges, profileDraftOf, profileDraftProblem } from '../../../drafts/profileDraft'
import { profileLinkText } from '../../../shared/profile'
import { CliError, type Connection } from '../../connection'
import { currentUser } from '../../lookup'
import {
    textFileValue,
    textValue,
    usageError,
    type Command,
    type Options,
    type Output,
    type Values,
} from '../../spec'
import { fieldsGiven, linksValue, nothingToChange, setText } from './shared'

const PROFILE_OPTIONS: Options = {
    first: { type: 'string' },
    last: { type: 'string' },
    email: { type: 'string' },
    phone: { type: 'string' },
    location: { type: 'string' },
    link: { type: 'string', multiple: true },
}

export const profileOf = (user: User | null) => ({
    firstName: user?.firstName ?? null,
    lastName: user?.lastName ?? null,
    email: user?.email ?? null,
    phone: user?.phone ?? null,
    location: user?.location ?? null,
    links: user?.links ?? [],
})

function profileText(profile: ReturnType<typeof profileOf>) {
    const name = [profile.firstName, profile.lastName].filter(Boolean).join(' ')
    const lines = [name, profile.email, profile.phone, profile.location].filter(
        (l): l is string => !!l,
    )
    for (const link of profile.links) lines.push(`${profileLinkText(link)}  ${link.url}`)
    return lines.length ? lines.join('\n') : 'No profile details yet.'
}

export async function showProfile(app: Connection): Promise<Output> {
    const profile = profileOf(await app.call('user:get'))
    return { data: profile, text: profileText(profile) }
}

export async function editProfile(app: Connection, values: Values): Promise<Output> {
    if (!fieldsGiven(PROFILE_OPTIONS, values).length) nothingToChange(PROFILE_OPTIONS)
    const user = await currentUser(app)
    const draft = profileDraftOf(user)
    setText(draft, 'firstName', textValue(values, 'first'))
    setText(draft, 'lastName', textValue(values, 'last'))
    setText(draft, 'email', textValue(values, 'email'))
    setText(draft, 'phone', textValue(values, 'phone'))
    setText(draft, 'location', textValue(values, 'location'))
    const links = linksValue(values)
    if (links !== undefined) draft.links = links
    const problem = profileDraftProblem(draft)
    if (problem) throw new CliError(problem)
    const patch = profileChanges(profileDraftOf(user), draft)
    const saved = profileOf(await app.call('user:update', patch))
    return { data: saved, text: `Updated profile\n${profileText(saved)}` }
}

export async function showNotes(app: Connection): Promise<Output> {
    const notes = (await app.call('user:get'))?.journalNotes ?? null
    return { data: { notes }, text: notes ?? 'No notes.' }
}

export async function editNotes(app: Connection, values: Values): Promise<Output> {
    const notes = await textFileValue(values, 'file')
    if (notes === undefined)
        usageError('Nothing to change. Give --file <path|-> (--file "" clears)')
    const saved = await app.call('user:update', { journalNotes: notes })
    return {
        data: { notes: saved.journalNotes },
        text: saved.journalNotes ? 'Saved notes' : 'Cleared notes',
    }
}

export const commands: Command[] = [
    {
        usage: 'journal profile show',
        summary: 'Your name, contact details and links',
        run: (app) => showProfile(app),
    },
    {
        usage: 'journal profile edit',
        summary: 'Change your name, contact details or links',
        help:
            '--first <name>  --last <name>  --email <address>  --phone <number>  --location <text>\n' +
            '--link label=url | --link <url> (repeatable; replaces every link, --link "" clears)',
        options: PROFILE_OPTIONS,
        run: (app, _args, v) => editProfile(app, v),
    },
    {
        usage: 'journal notes show',
        summary: 'Your journal notes, as markdown',
        run: (app) => showNotes(app),
    },
    {
        usage: 'journal notes edit',
        summary: 'Replace your journal notes',
        help: '--file <path|-> (markdown; - reads stdin, "" clears)',
        options: { file: { type: 'string' } },
        run: (app, _args, v) => editNotes(app, v),
    },
]
