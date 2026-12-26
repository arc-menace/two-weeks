// Every translation but English. Imported by the app's entry points only: the site shares modules that
// read the English catalog, and must not ship the rest (docs/i18n.md).
import de from './de.json'
import esMX from './es-MX.json'
import fr from './fr.json'
import { registerTranslations } from './messages'

registerTranslations({ de, 'es-MX': esMX, fr })
