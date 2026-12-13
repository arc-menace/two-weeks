// Ids for rows unique on a natural key: two devices adding the same skill or link
// offline make the same row, so sync merges fields instead of breaking a unique index.
// Here rather than src/shared, which stays free of node imports for the renderer.
import { createHash } from 'node:crypto'
import { skillKey } from '../shared/skills'

/** RFC 9562 version 5: SHA-1 over the namespace's bytes and the name, with the version and variant bits set. */
export function uuidV5(name: string, namespace: string): string {
    const hex = namespace.replace(/-/g, '')
    if (!/^[0-9a-f]{32}$/i.test(hex)) throw new Error(`not a uuid: ${namespace}`)
    const bytes = createHash('sha1')
        .update(Buffer.from(hex, 'hex'))
        .update(name, 'utf8')
        .digest()
        .subarray(0, 16)
    bytes.writeUInt8((bytes.readUInt8(6) & 0x0f) | 0x50, 6)
    bytes.writeUInt8((bytes.readUInt8(8) & 0x3f) | 0x80, 8)
    const h = bytes.toString('hex')
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

// One namespace per table, so the same key in two tables can't share an id. Never change these.
const SKILL_NAMESPACE = '53132eb9-78d8-406d-bccc-76a0556dc9e9'
const APPLICATION_CONTACT_NAMESPACE = 'ab80592a-1d13-4e38-ac89-016c310cae99'
const WORK_EXPERIENCE_REFERENCE_NAMESPACE = 'ae6f242e-8e00-4183-b015-a564ef8bc327'
const JOURNAL_TAG_NAMESPACE = '3c5ca115-585d-406b-9dda-508dfc383230'

export const skillId = (name: string) => uuidV5(skillKey(name), SKILL_NAMESPACE)

export const applicationContactId = (applicationTrackerId: string, contactId: string) =>
    uuidV5(`${applicationTrackerId}:${contactId}`, APPLICATION_CONTACT_NAMESPACE)

export const workExperienceReferenceId = (workExperienceId: string, contactId: string) =>
    uuidV5(`${workExperienceId}:${contactId}`, WORK_EXPERIENCE_REFERENCE_NAMESPACE)

// Owner ids are uuids unique across tables, so the owner's table needn't be in the key.
export const journalTagId = (ownerId: string, name: string) =>
    uuidV5(`${ownerId}:${skillKey(name)}`, JOURNAL_TAG_NAMESPACE)
