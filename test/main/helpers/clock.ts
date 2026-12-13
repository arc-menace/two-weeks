// The clock the main-process tests stamp with (src/db/clock.ts). clockSetup.ts installs a fresh real one per test.
import { createClock, installClock } from '../../../src/db/clock'

export const TEST_DEVICE_ID = '7e570000-0000-4000-8000-000000000001'

/** A fresh clock on the real wall: forgets earlier tests' stamps, so one can't leak into the next. */
export function useRealClock() {
    installClock(createClock({ deviceId: TEST_DEVICE_ID }))
}

/**
 * A fresh clock reading `at` until moved. Fresh, so it can start before stamps an earlier step
 * wrote, which a running clock never would. `useRealClock` (or the next test) puts the real one back.
 */
export function useFakeClock(at: Date | number) {
    let wall = +at
    installClock(createClock({ deviceId: TEST_DEVICE_ID, wall: () => wall }))
    return {
        set: (to: Date | number) => void (wall = +to),
        advance: (ms: number) => void (wall += ms),
    }
}
