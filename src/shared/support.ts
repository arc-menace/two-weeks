// Where the support actions (Settings > Support, the offer-accepted dialog) point.
import { t } from '../i18n'

/** Where releases, issues and the source live. */
export const REPO = 'arc-menace/two-weeks'
export const REPO_URL = `https://github.com/${REPO}`
export const SPONSOR_URL = 'https://github.com/sponsors/arc-menace'
export const COFFEE_URL = 'https://buymeacoffee.com/joehahn'
export const SITE_URL = 'https://two-weeks.net'

/** What "Share two weeks" copies. */
export const shareText = () => t('shared.support.shareText', { url: SITE_URL })
