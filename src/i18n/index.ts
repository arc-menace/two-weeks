// The node-free half of i18n, for main, shared and renderer scripts. Templates: vue.ts. Rules: docs/i18n.md.
export { t, tm, setMissingHandler } from './translate'
export { initLocale, uiLocale, formatLocale } from './locale'
export {
    compareText,
    DOCUMENT_LOCALE,
    dateFormatter,
    formatCurrency,
    formatDate,
    formatChoiceList,
    formatList,
    formatNumber,
    formatRelativeTime,
    formatTime,
    numberFormatter,
    relativeTimeFormatter,
} from './format'
export {
    hasMessage,
    DEFAULT_LOCALE,
    type Message,
    type MessageKey,
    type MessageParams,
} from './messages'
