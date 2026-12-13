import { describe, expect, it } from 'vitest'
import { INSTALLERS, installersFor } from '../.vitepress/theme/download/installers'
import {
    detectPlatform,
    type Platform,
    type PlatformHints,
} from '../.vitepress/theme/download/platform'

const UA = {
    winChrome:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36',
    winEdge:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36 Edg/141.0.0.0',
    winFirefox: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:144.0) Gecko/20100101 Firefox/144.0',
    winArmFirefox: 'Mozilla/5.0 (Windows NT 10.0; ARM64; rv:144.0) Gecko/20100101 Firefox/144.0',
    macSafari:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15',
    macChrome:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36',
    macFirefox:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:144.0) Gecko/20100101 Firefox/144.0',
    ubuntuFirefox: 'Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:144.0) Gecko/20100101 Firefox/144.0',
    fedoraFirefox: 'Mozilla/5.0 (X11; Fedora; Linux x86_64; rv:144.0) Gecko/20100101 Firefox/144.0',
    linuxChrome:
        'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36',
    chromeOS:
        'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36',
    iPhone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1',
    // iPadOS 13+ sends the desktop Mac string.
    iPad: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Safari/605.1.15',
    iPadOld:
        'Mozilla/5.0 (iPad; CPU OS 12_5_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/12.1.2 Mobile/15E148 Safari/604.1',
    androidPhone:
        'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36',
    androidTablet:
        'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36',
}

describe('detectPlatform from the user agent', () => {
    const cases: [string, PlatformHints, Platform][] = [
        ['Windows Chrome', { userAgent: UA.winChrome }, 'windows'],
        ['Windows Edge', { userAgent: UA.winEdge }, 'windows'],
        ['Windows Firefox', { userAgent: UA.winFirefox }, 'windows'],
        ['Windows on ARM', { userAgent: UA.winArmFirefox }, 'windows'],
        ['macOS Safari on Apple silicon', { userAgent: UA.macSafari }, 'mac'],
        ['macOS Chrome', { userAgent: UA.macChrome }, 'mac'],
        ['macOS Firefox', { userAgent: UA.macFirefox }, 'mac'],
        ['Ubuntu Firefox', { userAgent: UA.ubuntuFirefox }, 'linux'],
        ['Fedora Firefox', { userAgent: UA.fedoraFirefox }, 'linux'],
        ['Linux Chrome', { userAgent: UA.linuxChrome }, 'linux'],
        ['ChromeOS', { userAgent: UA.chromeOS }, 'unknown'],
        ['iPhone', { userAgent: UA.iPhone, maxTouchPoints: 5 }, 'unknown'],
        ['iPad on iPadOS 13+', { userAgent: UA.iPad, maxTouchPoints: 5 }, 'unknown'],
        ['iPad on iOS 12', { userAgent: UA.iPadOld, maxTouchPoints: 5 }, 'unknown'],
        ['Android phone', { userAgent: UA.androidPhone, maxTouchPoints: 5 }, 'unknown'],
        ['Android tablet', { userAgent: UA.androidTablet, maxTouchPoints: 10 }, 'unknown'],
        ['empty', { userAgent: '' }, 'unknown'],
        ['unrecognized', { userAgent: 'curl/8.7.1' }, 'unknown'],
    ]

    it.each(cases)('%s', (_name, hints, expected) => {
        expect(detectPlatform(hints)).toBe(expected)
    })
})

describe('detectPlatform from userAgentData', () => {
    // Chromium freezes the user agent string, so userAgentData wins when they disagree.
    const cases: [string, PlatformHints, Platform][] = [
        ['macOS', { userAgent: UA.winChrome, uaPlatform: 'macOS', uaMobile: false }, 'mac'],
        ['Windows', { userAgent: UA.macChrome, uaPlatform: 'Windows', uaMobile: false }, 'windows'],
        ['Linux', { userAgent: UA.winChrome, uaPlatform: 'Linux', uaMobile: false }, 'linux'],
        [
            'Android',
            { userAgent: UA.androidTablet, uaPlatform: 'Android', uaMobile: false },
            'unknown',
        ],
        [
            'Chrome OS',
            { userAgent: UA.chromeOS, uaPlatform: 'Chrome OS', uaMobile: false },
            'unknown',
        ],
        [
            'mobile flag',
            { userAgent: UA.androidPhone, uaPlatform: 'Linux', uaMobile: true },
            'unknown',
        ],
        ['empty platform', { userAgent: UA.macChrome, uaPlatform: '', uaMobile: false }, 'mac'],
    ]

    it.each(cases)('%s', (_name, hints, expected) => {
        expect(detectPlatform(hints)).toBe(expected)
    })
})

describe('installers', () => {
    it.each(['mac', 'windows', 'linux'] as const)('%s has at least one installer', (platform) => {
        expect(installersFor(platform).length).toBeGreaterThan(0)
    })

    it('has none for unknown', () => {
        expect(installersFor('unknown')).toEqual([])
    })

    it('offers both Linux packages', () => {
        expect(installersFor('linux').map((i) => i.file)).toEqual([
            'two-weeks-linux-amd64.deb',
            'two-weeks-linux-x86_64.rpm',
        ])
    })

    it('uses unique file names with no version in them', () => {
        const files = INSTALLERS.map((i) => i.file)
        expect(new Set(files).size).toBe(files.length)
        for (const file of files) expect(file).not.toMatch(/\d+\.\d+/)
    })
})
