// `docs history`: a document's versions (sc-156), each named by a prefix of its commit.
import type { Connection } from '../../connection'
import { dayTime, resolveId, shortId, table } from '../../format'
import type { Command, Output } from '../../spec'
import { folderPath } from './shared'

export async function listVersions(app: Connection, given: string): Promise<Output> {
    const path = folderPath(given)
    const versions = await app.call('documents:versions', path)
    const rows = versions.map((v) => [
        shortId(v.oid),
        dayTime(v.date),
        v.path === path ? '' : v.path,
        v.message,
    ])
    return {
        data: versions,
        text: versions.length
            ? table(['VERSION', 'DATE', 'THEN AT', 'CHANGE'], rows, [2])
            : `No history for ${path} yet.`,
    }
}

async function resolveVersion(app: Connection, path: string, given: string) {
    const versions = (await app.call('documents:versions', path)).map((v) => ({ ...v, id: v.oid }))
    return resolveId(versions, given, 'version', (v) => `${dayTime(v.date)}  ${v.message}`)
}

export async function showVersion(app: Connection, given: string, version: string) {
    const path = folderPath(given)
    const v = await resolveVersion(app, path, version)
    const content = await app.call('documents:readVersion', v.oid, v.path)
    return { data: { ...v, content }, text: content }
}

export async function restoreVersion(app: Connection, given: string, version: string) {
    const path = folderPath(given)
    const v = await resolveVersion(app, path, version)
    const file = await app.call('documents:restoreVersion', path, v.oid, v.path)
    return {
        data: file,
        text: `Restored ${file.path} to ${shortId(v.oid)} (${dayTime(v.date)})`,
    }
}

export const commands: Command[] = [
    {
        usage: 'docs history <path>',
        summary: "A document's versions, newest first, through renames",
        run: (app, [path]) => listVersions(app, path!),
    },
    {
        usage: 'docs history show <path> <version>',
        summary: "Print a version's markdown",
        run: (app, [path, version]) => showVersion(app, path!, version!),
    },
    {
        usage: 'docs history restore <path> <version>',
        summary: "Write a version's markdown and look over the document",
        run: (app, [path, version]) => restoreVersion(app, path!, version!),
    },
]
