// Which build is running, and that every build has its icon files.
import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { appIconName, buildChannelFor } from '../../src/shared/buildChannel'
import { LIGHT_COLORS } from '../../src/shared/themeColors'

const asset = (file: string) => new URL(`../../assets/app-icon/${file}`, import.meta.url)

describe('buildChannelFor', () => {
    // covers APP-19
    it.each(['1.0.0-beta.3', '1.0.0-rc.1', '2.1.0-alpha', '1.0.0-beta.3+build.7'])(
        'calls a packaged %s a beta',
        (version) => {
            expect(buildChannelFor(version, true)).toBe('beta')
        },
    )

    // covers APP-19
    it.each(['1.0.0', '1.0.0+2026-12-22'])('calls a packaged %s stable', (version) => {
        expect(buildChannelFor(version, true)).toBe('stable')
    })

    // covers APP-19
    it.each(['1.0.0', '1.0.0-beta.3'])('calls an unpackaged %s dev', (version) => {
        expect(buildChannelFor(version, false)).toBe('dev')
    })
})

describe('app icon files', () => {
    it('keeps the plain icon for stable builds only', () => {
        expect(appIconName('stable')).toBe('icon')
        expect(appIconName('beta')).not.toBe('icon')
        expect(appIconName('dev')).not.toBe('icon')
    })

    // Packager skips a missing .icon without a word, and the app then ships with the wrong icon.
    it.each(['stable', 'beta', 'dev'] as const)('has every format for %s', (channel) => {
        for (const ext of ['ico', 'png', 'icns', 'icon/icon.json'])
            expect(existsSync(asset(`${appIconName(channel)}.${ext}`)), ext).toBe(true)
    })

    // A color changed without rerunning `npm run generate-icons` would part the icon from the tag in the app.
    it.each(['beta', 'dev'] as const)("draws the %s tag in the app's own colors", (channel) => {
        const tag = readFileSync(asset(`${appIconName(channel)}.icon/Assets/tag.svg`), 'utf-8')
        expect([...tag.matchAll(/fill="([^"]+)"/g)].map((m) => m[1])).toEqual([
            LIGHT_COLORS[channel],
            LIGHT_COLORS[`${channel}-on`],
        ])
    })

    it.each(['beta', 'dev'] as const)('puts the %s tag over the hand-made .icon', (channel) => {
        const groups = (name: string) =>
            (
                JSON.parse(readFileSync(asset(`${name}.icon/icon.json`), 'utf-8')) as {
                    groups: unknown[]
                }
            ).groups
        const tagged = groups(appIconName(channel))
        expect(JSON.stringify(tagged[0])).toContain('tag.svg')
        expect(tagged.slice(1)).toEqual(groups('icon'))
    })
})
