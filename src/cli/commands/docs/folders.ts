// `docs folders`: the resume folders (SET-22, SET-54..58), a typed path in place of the dialog's pick.
import type { ResumeFolderPick, ResumeFolderRole } from '../../../shared/resumeFolders'
import { confirmMessage } from '../../../shared/resumeFolders'
import type { Connection } from '../../connection'
import { table } from '../../format'
import { usageError, YES, type Command, type Output, type Values } from '../../spec'
import { localPath } from './shared'

export async function listFolders(app: Connection): Promise<Output> {
    const folders = await app.call('documents:folders')
    const rows = folders.map((f) => [
        f.path,
        [f.primary && 'Primary', f.isDefault && 'Default', f.missing && 'Not found']
            .filter(Boolean)
            .join(', '),
    ])
    return { data: folders, text: table(['PATH', ''], rows, [0]) }
}

/** A pick that needs a yes is saved with --yes, as the window's "Use folder" does. */
async function settle(app: Connection, pick: ResumeFolderPick, values: Values) {
    if (pick.status === 'confirm') {
        if (!values.yes) usageError(`${confirmMessage(pick)} Run again with --yes to use it.`)
        return app.call('documents:confirmFolder', pick.token)
    }
    if (pick.status === 'cancelled') throw new Error('a typed folder came back cancelled')
    return pick
}

async function folderOutput(app: Connection, text: string): Promise<Output> {
    const listed = await listFolders(app)
    return { data: listed.data, text: `${text}\n${listed.text}` }
}

export async function addFolder(app: Connection, given: string, values: Values): Promise<Output> {
    const folder = localPath(given)
    const role: ResumeFolderRole = values.primary ? 'primary' : 'other'
    await settle(app, await app.call('documents:proposeFolder', folder, role), values)
    return folderOutput(
        app,
        role === 'primary' ? `${folder} is now the primary folder.` : `Added ${folder}.`,
    )
}

export async function useDefaultFolder(app: Connection, values: Values): Promise<Output> {
    await settle(app, await app.call('documents:useDefaultFolder'), values)
    return folderOutput(app, 'The default folder is now the primary folder.')
}

/** The listed path the user meant: as typed, or made absolute here. */
async function listedFolder(app: Connection, given: string) {
    const folders = await app.call('documents:folders')
    const absolute = localPath(given)
    return folders.find((f) => f.path === given || f.path === absolute)?.path ?? absolute
}

export async function makePrimaryFolder(app: Connection, given: string): Promise<Output> {
    const folder = await listedFolder(app, given)
    await app.call('documents:makePrimaryFolder', folder)
    return folderOutput(app, `${folder} is now the primary folder.`)
}

export async function removeFolder(app: Connection, given: string): Promise<Output> {
    const folder = await listedFolder(app, given)
    await app.call('documents:removeFolder', folder)
    return folderOutput(app, `Removed ${folder}. Its files stay where they are.`)
}

export const commands: Command[] = [
    {
        usage: 'docs folders list',
        summary: 'List the resume folders, the primary first',
        run: (app) => listFolders(app),
    },
    {
        usage: 'docs folders add <path>',
        summary: 'Add a resume folder; --primary uses it as the primary',
        help: '--primary  --yes (use a large folder, or one holding listed folders)',
        options: { primary: { type: 'boolean' }, ...YES },
        run: (app, [path], v) => addFolder(app, path!, v),
    },
    {
        usage: 'docs folders primary <path>',
        summary: 'Make one of the other folders the primary',
        run: (app, [path]) => makePrimaryFolder(app, path!),
    },
    {
        usage: 'docs folders remove <path>',
        summary: 'Stop using one of the other folders (its files stay)',
        run: (app, [path]) => removeFolder(app, path!),
    },
    {
        usage: 'docs folders use-default',
        summary: 'Make the default folder the primary',
        help: '--yes (use it even when large, or holding listed folders)',
        options: YES,
        run: (app, _args, v) => useDefaultFolder(app, v),
    },
]
