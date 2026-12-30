/** Timing of onboarding's AI tools check; its own module so the Animation tester can start its sliders here. */
export type AiScanTiming = {
    /** How long a ripple takes to grow and fade. */
    rippleMs: number
    /** A ripple's full diameter. */
    ripplePx: number
    /** The shortest a check shows, so a quick one doesn't flash by. */
    minMs: number
    /** How far each found tool's card comes in behind the one before it. */
    staggerMs: number
}

export const AI_SCAN: AiScanTiming = {
    rippleMs: 2400,
    ripplePx: 170,
    minMs: 1200,
    staggerMs: 90,
}
