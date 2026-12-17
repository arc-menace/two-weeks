// Which platforms install an update and which only hear of one, the version order an offer needs,
// and which GitHub answers count as a release (sc-134).
import { describe, expect, it } from 'vitest'
import { isNewerVersion, parseLatestRelease, updateModeFor } from '../../src/shared/appUpdate'

describe('updateModeFor', () => {
    it('never checks in a dev build', () => {
        for (const platform of ['win32', 'darwin', 'linux']) {
            expect(updateModeFor(platform, false)).toBe('none')
        }
    })

    it('installs on Windows and macOS and only notifies on Linux', () => {
        expect(updateModeFor('win32', true)).toBe('install')
        expect(updateModeFor('darwin', true)).toBe('install')
        expect(updateModeFor('linux', true)).toBe('notify')
    })

    it('only notifies on macOS when the app is outside Applications, which Squirrel.Mac cannot update', () => {
        expect(updateModeFor('darwin', true, false)).toBe('notify')
        expect(updateModeFor('win32', true, false)).toBe('install')
    })
})

describe('isNewerVersion', () => {
    it.each([
        ['1.0.1', '1.0.0'],
        ['1.1.0', '1.0.9'],
        ['2.0.0', '1.99.99'],
        ['1.10.0', '1.9.0'],
        ['v1.0.1', '1.0.0'],
        ['1.0.0', '1.0.0-beta.3'],
        ['1.0.0-beta.10', '1.0.0-beta.9'],
        ['1.0.0-beta.1', '1.0.0-beta'],
        ['1.0.0-beta', '1.0.0-alpha.5'],
        ['1.0.0-rc', '1.0.0-99'],
    ])('%s is newer than %s', (candidate, current) => {
        expect(isNewerVersion(candidate, current)).toBe(true)
        expect(isNewerVersion(current, candidate)).toBe(false)
    })

    it('is false for the same version, with or without a v', () => {
        expect(isNewerVersion('1.2.3', '1.2.3')).toBe(false)
        expect(isNewerVersion('v1.2.3', '1.2.3')).toBe(false)
    })

    it('never offers a tag that is not a version', () => {
        for (const tag of ['latest', '1.2', '1.2.3.4', 'release-2']) {
            expect(isNewerVersion(tag, '0.0.1')).toBe(false)
        }
    })
})

describe('parseLatestRelease', () => {
    const release = { tag_name: 'v1.2.0', html_url: 'https://github.com/o/r/releases/tag/v1.2.0' }

    it('takes the version without its v, and the release page', () => {
        expect(parseLatestRelease(release)).toEqual({
            version: '1.2.0',
            url: 'https://github.com/o/r/releases/tag/v1.2.0',
        })
    })

    it('refuses a body missing either field, or a tag that is not a version', () => {
        expect(parseLatestRelease(null)).toBeNull()
        expect(parseLatestRelease({ tag_name: 'v1.2.0' })).toBeNull()
        expect(parseLatestRelease({ ...release, tag_name: 'nightly' })).toBeNull()
    })

    it('only links to GitHub', () => {
        expect(parseLatestRelease({ ...release, html_url: 'https://example.com/x' })).toBeNull()
    })
})
