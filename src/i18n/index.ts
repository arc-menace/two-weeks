// The node-free half of i18n, for main, shared and renderer scripts. Templates: vue.ts. Rules: docs/i18n.md.
export { t, tm, setMissingHandler } from './translate'
export { initLocale, isLocale, setLanguage, uiLocale, formatLocale } from './locale'
export {
    compareText,
    DOCUMENT_LOCALE,
    dateFormatter,
    decimalMark,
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
    SUPPORTED_LOCALES,
    type Locale,
    type Message,
    type MessageKey,
    type MessageParams,
} from './messages'
