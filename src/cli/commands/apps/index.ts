// `apps`: applications, their listings and what hangs off them, one file per subcommand group.
import type { Command } from '../../spec'
import { commands as applications } from './applications'
import { commands as contacts } from './contacts'
import { commands as documents } from './documents'
import { commands as prosCons } from './prosCons'
import { commands as questions } from './questions'

export { addApp, deleteApp, listApps, moveApp, setFavorite, showApp } from './applications'
export { addAppContact, editAppContact, removeAppContact } from './contacts'
export { attachFile, linkDocument, newDocument, setDocumentSent, unlinkDocument } from './documents'
export { editApp } from './listing'
export { addProCon, deleteProCon, editProCon } from './prosCons'
export { addQuestion, deleteQuestion, editQuestion } from './questions'

export const commands: Command[] = [
    ...applications,
    ...contacts,
    ...prosCons,
    ...questions,
    ...documents,
]
