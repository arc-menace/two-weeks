// Every mount gets the app's i18n, and a key the catalog lacks fails the test instead of rendering its path.
import { config } from '@vue/test-utils'
import { initLocale, setMissingHandler } from '../../../src/i18n'
import { createAppI18n, setTemplateMissingHandler } from '../../../src/i18n/vue'

const fail = (key: string) => {
    throw new Error(`[i18n] missing message: ${key}`)
}
setMissingHandler(fail)
setTemplateMissingHandler(fail)
// The format locale the tests' expected dates and numbers were written in
initLocale('en-US')
config.global.plugins.push(createAppI18n())
