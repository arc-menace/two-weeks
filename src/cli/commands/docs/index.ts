// `docs`: resumes and cover letters in the resume folders (sc-448), one file per subcommand group.
import type { Command } from '../../spec'
import { commands as files } from './files'
import { commands as folders } from './folders'
import { commands as history } from './history'
import { commands as look } from './look'
import { commands as output } from './output'

export {
    deleteDocument,
    listDeleted,
    listDocuments,
    moveDocument,
    newDocument,
    newStarter,
    renameDocument,
    restoreDocument,
    saveDocumentAs,
    showDocument,
    writeDocument,
} from './files'
export {
    addFolder,
    listFolders,
    makePrimaryFolder,
    removeFolder,
    useDefaultFolder,
} from './folders'
export { listVersions, restoreVersion, showVersion } from './history'
export {
    copyStyle,
    markUpToDate,
    setTemplate,
    showStyle,
    styleSettings,
    templateChanges,
    writeStyle,
} from './look'
export { checkDocument, renderDocument } from './output'

export const commands: Command[] = [...files, ...output, ...history, ...look, ...folders]
