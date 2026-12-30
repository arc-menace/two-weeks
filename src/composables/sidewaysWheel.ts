// A plain mouse wheel scrolling a row sideways, for one that hides its scrollbar. Each notch glides, and
// notches that come faster than that add up. Script-driven, as `behavior: 'smooth'` restarts its easing
// on every call and stutters under a spinning wheel.
import { prefersReducedMotion } from './reducedMotion'

/** The share of the wheel's distance a row moves; a full notch would be most of a tab. */
const DISTANCE = 0.6
/** The glide covers about two thirds of what is left in each of these. */
const EASE_MS = 60

type Glide = { target: number; at: number; time: number }
const glides = new WeakMap<HTMLElement, Glide>()

function step(el: HTMLElement, glide: Glide, now: number) {
    if (glides.get(el) !== glide) return
    // Something else scrolled it, like a tab brought into view. Over a pixel, as scrollLeft is rounded.
    if (Math.abs(el.scrollLeft - glide.at) > 1.5) {
        glides.delete(el)
        return
    }
    const left = glide.target - glide.at
    const done = Math.abs(left) < 0.5
    // A frame's time can be just before the wheel event that asked for it.
    const passed = Math.max(0, now - glide.time)
    glide.at = done ? glide.target : glide.at + left * (1 - Math.exp(-passed / EASE_MS))
    glide.time = Math.max(now, glide.time)
    el.scrollLeft = glide.at
    if (done) glides.delete(el)
    else requestAnimationFrame((next) => step(el, glide, next))
}

/** A `wheel` handler. Leaves the event alone once the row can go no further that way, so one around it can. */
export function scrollSideways(event: WheelEvent) {
    const el = event.currentTarget as HTMLElement
    if (event.defaultPrevented || event.deltaX !== 0) return
    const end = el.scrollWidth - el.clientWidth
    const gliding = glides.get(el)
    const from = gliding?.target ?? el.scrollLeft
    if ((event.deltaY > 0 ? end - from : from) < 1) return
    event.preventDefault()

    const target = Math.min(end, Math.max(0, from + event.deltaY * DISTANCE))
    if (prefersReducedMotion()) {
        el.scrollLeft = target
    } else if (gliding) {
        gliding.target = target
    } else {
        const glide = { target, at: el.scrollLeft, time: performance.now() }
        glides.set(el, glide)
        requestAnimationFrame((now) => step(el, glide, now))
    }
}
