/** Timing of AppLogo's entrance and its double ripple; its own module so the animation tester can start its sliders here. */
export type LogoPulse = {
    /** How long a ring takes to grow to full size. */
    growMs: number
    /** How much longer than the growth its fade lasts, so it lingers at full size. */
    fadeMs: number
    /** How far the second ring starts behind the first. */
    gapMs: number
    /** How far a ring grows past the teal square, as a fraction of the mark's size. */
    spread: number
}

export const LOGO_PULSE: LogoPulse = { growMs: 475, fadeMs: 350, gapMs: 100, spread: 0.3 }

export type LogoEntrance = {
    /** How long the dark square takes to pop in. */
    squareMs: number
    /** How far the teal square starts behind it. */
    spinDelayMs: number
    /** How long the teal square takes to grow and turn into place. */
    spinMs: number
    /** How far it turns. */
    spinDeg: number
    /** The pause between it landing and the first ripple. */
    settleMs: number
}

// The same as the end card of the marketing videos.
export const LOGO_ENTRANCE: LogoEntrance = {
    squareMs: 350,
    spinDelayMs: 120,
    spinMs: 550,
    spinDeg: 135,
    settleMs: 80,
}

/** The pause between the ripples fading and the wordmark sliding out. */
export const WORDMARK_DELAY_MS = 0

export const LOADER_EASINGS = ['ease-in-out', 'ease', 'ease-in', 'ease-out', 'linear'] as const

/** The loading bar SplashScreen shows under the logo when startup outlasts the reveal. The Windows install
 *  splash copies it: run `npm run generate-icons` after a change. */
export type SplashLoader = {
    /** How long the fill takes to cross the track once. */
    sweepMs: number
    easing: (typeof LOADER_EASINGS)[number]
    trackWidthPx: number
    thicknessPx: number
    /** The moving fill, as a percent of the track. */
    fillPct: number
    /** From the logo's bottom to the track. */
    gapPx: number
}

export const SPLASH_LOADER: SplashLoader = {
    sweepMs: 1400,
    easing: 'ease',
    trackWidthPx: 180,
    thicknessPx: 4,
    fillPct: 25,
    gapPx: 12,
}
