/** Timing of the tour's double ring; its own module so the animation tester can start its sliders here. */
export type TourRingTiming = {
    /** How long a ring takes to grow to full size. */
    growMs: number
    /** How much longer than the growth its fade lasts. */
    fadeMs: number
    /** How far the second ring starts behind the first. */
    gapMs: number
    /** How far a ring grows past its button. */
    spreadPx: number
    /** How often the pair goes out again. */
    cycleMs: number
}

// Tuned in the Animation tester. 10px stays clear of the popover's own teal border, 16px out from Next.
export const TOUR_RINGS: TourRingTiming = {
    growMs: 300,
    fadeMs: 500,
    gapMs: 110,
    spreadPx: 10,
    cycleMs: 1500,
}
