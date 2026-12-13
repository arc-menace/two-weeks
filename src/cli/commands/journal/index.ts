// `journal`: the job journal and profile, one file per subcommand group.
import type { Command } from '../../spec'
import { commands as credentialsCommands } from './credentials'
import { commands as exportCommands } from './export'
import { commands as highlightsCommands } from './highlights'
import { commands as jobsCommands } from './jobs'
import { commands as profileCommands } from './profile'
import { commands as referencesCommands } from './references'
import { commands as skillsCommands } from './skills'

export { awards, certifications, education } from './credentials'
export { exportJournal } from './export'
export { highlights, listHighlights } from './highlights'
export { jobs, showJob } from './jobs'
export { editNotes, editProfile, showNotes, showProfile } from './profile'
export { addReference, editReference, removeReference } from './references'
export {
    addToSection,
    deleteFromSection,
    descriptionValue,
    editInSection,
    linksValue,
    listSection,
    loadJournal,
    metricsValue,
    monthValue,
    resolveJob,
    type Section,
} from './shared'
export { addSkill, deleteSkill, editSkill, listSkills } from './skills'

export const commands: Command[] = [
    ...profileCommands,
    ...jobsCommands,
    ...highlightsCommands,
    ...credentialsCommands,
    ...skillsCommands,
    ...referencesCommands,
    ...exportCommands,
]
