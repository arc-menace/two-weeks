// One shared "now" for every page that reads the time: the Applications list and
// details, the company page, Home and the Documents navigator. One value at a
// time, so two components never land on opposite sides of a step's date; ticking,
// so a page left open overnight or past an interview doesn't go stale. Runs only
// while in use.
import { computed, getCurrentScope, onScopeDispose, shallowRef, type ComputedRef } from 'vue'

const TICK_MS = 60_000

const now = shallowRef(new Date())
const current = computed(() => now.value)
let users = 0
let timer: ReturnType<typeof setInterval> | undefined

function tick() {
    now.value = new Date()
}

const minuteOf = (date: Date) => Math.floor(date.getTime() / TICK_MS)

// Every alt-tab fires this and a new value redraws each reader, so a focus within the minute shown is skipped.
function catchUp() {
    if (minuteOf(new Date()) !== minuteOf(now.value)) tick()
}

function start() {
    tick()
    timer = setInterval(tick, TICK_MS)
    // Timers are throttled while the window is hidden.
    window.addEventListener('focus', catchUp)
}

function stop() {
    clearInterval(timer)
    timer = undefined
    window.removeEventListener('focus', catchUp)
}

/** Ticks early when one of `dates` has passed since the last tick, so a step just added counts at once. */
export function catchUpNow(dates: Iterable<Date>) {
    const wall = new Date()
    for (const date of dates) if (date > now.value && date <= wall) return tick()
}

export function useNow(): ComputedRef<Date> {
    if (users++ === 0) start()
    if (getCurrentScope()) {
        onScopeDispose(() => {
            if (--users === 0) stop()
        })
    }
    return current
}
