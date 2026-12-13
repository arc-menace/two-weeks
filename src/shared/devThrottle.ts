// Dev options that make this machine feel like a slow one, so loading and error states show.
// Each is off by default, kept in main's memory, and resets when the app restarts.

export const DATA_LEVELS = ['300 ms', '1 s', '3 s'] as const
export const NETWORK_LEVELS = ['2 s', '8 s', 'Flaky', 'Offline'] as const
export const CPU_LEVELS = ['4×', '6×', '20×'] as const

export type DataLevel = (typeof DATA_LEVELS)[number]
export type NetworkLevel = (typeof NETWORK_LEVELS)[number]
export type CpuLevel = (typeof CPU_LEVELS)[number]

export interface DevThrottle {
    /** Delays each IPC reply, which is where a slow disk and CPU make the user wait. */
    data: { on: boolean; level: DataLevel }
    /** Delays (or fails) every request main makes to a site. */
    network: { on: boolean; level: NetworkLevel }
    /** Chromium's CPU throttle on the main window's renderer. */
    cpu: { on: boolean; level: CpuLevel }
}

export const DEFAULT_DEV_THROTTLE: DevThrottle = {
    data: { on: false, level: '1 s' },
    network: { on: false, level: '2 s' },
    cpu: { on: false, level: '6×' },
}
