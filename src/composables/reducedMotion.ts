// The OS "reduce motion" setting, for motion started from script. CSS motion
// answers the same setting through index.css's reduced-motion rules.

export function prefersReducedMotion() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** The `behavior` for a scroll that would glide: a jump when the user asked for less motion. */
export function smoothScrollBehavior(): ScrollBehavior {
    return prefersReducedMotion() ? 'instant' : 'smooth'
}
