export type Platform = 'mac' | 'windows' | 'linux' | 'unknown'

export interface PlatformHints {
    userAgent: string
    // navigator.userAgentData, Chromium only
    uaPlatform?: string
    uaMobile?: boolean
    maxTouchPoints?: number
}

// Phones, tablets and ChromeOS come back 'unknown': there is no installer for them.
export function detectPlatform({
    userAgent,
    uaPlatform,
    uaMobile,
    maxTouchPoints = 0,
}: PlatformHints): Platform {
    if (uaMobile) return 'unknown'
    switch (uaPlatform) {
        case 'macOS':
            return 'mac'
        case 'Windows':
            return 'windows'
        case 'Linux':
            return 'linux'
        case undefined:
        case '':
            break
        default:
            return 'unknown'
    }

    // Android's user agent says Linux, and ChromeOS's says X11.
    if (/Android|iPhone|iPod|iPad|Mobile|CrOS/.test(userAgent)) return 'unknown'
    if (/Windows/.test(userAgent)) return 'windows'
    // iPadOS 13+ claims to be a Mac. A real Mac has no touch screen.
    if (/Macintosh|Mac OS X/.test(userAgent)) return maxTouchPoints > 1 ? 'unknown' : 'mac'
    if (/Linux|X11/.test(userAgent)) return 'linux'
    return 'unknown'
}

interface UserAgentData {
    platform: string
    mobile: boolean
}

export function browserPlatform(): Platform {
    const data = (navigator as Navigator & { userAgentData?: UserAgentData }).userAgentData
    return detectPlatform({
        userAgent: navigator.userAgent,
        uaPlatform: data?.platform,
        uaMobile: data?.mobile,
        maxTouchPoints: navigator.maxTouchPoints,
    })
}
