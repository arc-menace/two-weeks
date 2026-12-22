// The theme's colors, the one copy main and the renderer import. index.css's `@theme` can't import a TS
// module, so test/shared/themeColors.test.ts holds its --color-* values (and index.html's splash) to these.

/** Light mode: every `--color-*` in index.css's `@theme` block. */
export const LIGHT_COLORS = {
    primary: '#007b67',
    'brand-50': '#e7f6f1',
    'brand-100': '#c3e9de',
    'brand-500': '#007b67',
    'brand-600': '#026756',
    'brand-700': '#005546',
    page: '#f0f0f0',
    paper: '#ffffff',
    surface: '#f0f0f0',
    card: '#ffffff',
    raised: '#ffffff',
    line: '#dcdcd8',
    'line-strong': '#8b8b87',
    ink: '#1c2422',
    'ink-soft': '#5c6663',
    'ink-faint': '#656e6b',
    scrollbar: '#7a8380',
    danger: '#be251c',
    'danger-fill': '#be251c',
    warning: '#a8630a',
    violet: '#8b5cf6',
    ai: '#336fe5',
    'ai-hover': '#215cd0',
    'ai-on': '#ffffff',
    'ai-50': '#e9f1ff',
    'ai-100': '#d0e0fe',
    'ai-text': '#1f5ace',
    beta: '#0074c2',
    'beta-on': '#ffffff',
    dev: '#e0a43a',
    'dev-on': '#1c2422',
} as const

export type ThemeColor = keyof typeof LIGHT_COLORS
export type Theme = 'light' | 'dark'

/** Dark mode: only what `:root[data-theme='dark']` overrides; the rest stays light. */
export const DARK_OVERRIDES = {
    'brand-50': '#183d34',
    'brand-100': '#215247',
    'brand-500': '#1fbfa2',
    'brand-600': '#33caad',
    'brand-700': '#60d6bb',
    page: '#14181a',
    paper: '#14181a',
    surface: '#262b2e',
    card: '#262b2e',
    raised: '#323a3d',
    line: '#454f4c',
    'line-strong': '#798480',
    ink: '#eef1ef',
    'ink-soft': '#a9b2af',
    'ink-faint': '#98a5a1',
    scrollbar: '#74807c',
    danger: '#ff8270',
    warning: '#e0a43a',
    violet: '#a78bfa',
    'ai-50': '#27354f',
    'ai-100': '#30456b',
    'ai-text': '#8cb4fe',
} as const satisfies Partial<Record<ThemeColor, string>>

export const THEME_COLORS: Record<Theme, Record<ThemeColor, string>> = {
    light: LIGHT_COLORS,
    dark: { ...LIGHT_COLORS, ...DARK_OVERRIDES },
}

/** The native title bar overlay: the page behind it, so its strip disappears, and ink glyphs. */
export function titleBarOverlay(theme: Theme): { color: string; symbolColor: string } {
    return { color: THEME_COLORS[theme].page, symbolColor: THEME_COLORS[theme].ink }
}
