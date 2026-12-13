// How the AI chats word a token count, a reply's time and what a session runs with.
import type { AiUsage } from '../shared/ai'
import type { useDeviceSettingsStore } from '../store/deviceSettings'
import { formatNumber, t } from '../i18n'

const tokens = (n: number) => formatNumber(n, { notation: 'compact', maximumFractionDigits: 1 })

/** "41K in, 2.3K out tokens"; '' when the provider reported none. */
export const usageText = (u: AiUsage | null | undefined) =>
    u
        ? t('composables.aiUsage.tokens', {
              input: tokens(u.inputTokens),
              output: tokens(u.outputTokens),
          })
        : ''

/** "42s", or "1m 05s" from a minute up. */
export function durationText(seconds: number) {
    if (seconds < 60) return t('composables.aiUsage.seconds', { seconds })
    return t('composables.aiUsage.minutes', {
        minutes: Math.floor(seconds / 60),
        seconds: String(seconds % 60).padStart(2, '0'),
    })
}

/** "Opus · medium thinking" from the resume chat's settings, or the model alone when it has no thinking level. */
export function resumeRunLabel(deviceStore: ReturnType<typeof useDeviceSettingsStore>) {
    const model = deviceStore.taskModel('resume-chat')
    if (!model) return ''
    const effort = deviceStore.taskEffort('resume-chat')
    return deviceStore.aiProvider?.capabilities.effort && model.supportsEffort
        ? t(`composables.aiUsage.runLabel.${effort}`, { model: model.label })
        : model.label
}
