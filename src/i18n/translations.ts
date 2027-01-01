// Every translation but English, for main, the harness and tests. Not the window, which loads one
// (loadTranslation.ts), nor the site, which shares modules that read the English catalog (docs/i18n.md).
import de from './de.json'
import esMX from './es-MX.json'
import fr from './fr.json'
import { registerTranslations } from './messages'

registerTranslations({ de, 'es-MX': esMX, fr })
