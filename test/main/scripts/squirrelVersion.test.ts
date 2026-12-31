// The Windows package's version sorts as text in release order, which is how Squirrel's launcher compares it.
import { describe, expect, it } from 'vitest'

import { squirrelVersion } from '../../../scripts/squirrel-version'

/** What electron-winstaller makes of a version: the label's dots go, and the folder is named after it. */
const packed = (version: string) => squirrelVersion(version).split('-')[1]!.replaceAll('.', '')

describe('squirrelVersion', () => {
    it('sorts pre-releases as text in the order they are released', () => {
        const labels = [1, 2, 8, 9, 10, 11, 99, 100, 101].map((n) => packed(`1.0.0-beta.${n}`))
        labels.push(packed('1.0.0-rc.1'), packed('1.0.0-rc.10'))
        expect([...labels].sort()).toEqual(labels)
    })

    it.each(['1.0.0-beta.7', '1.0.0-beta.9', '1.0.0', '2.10.12'])(
        'leaves %s as it is, so installed versions still compare',
        (version) => {
            expect(squirrelVersion(version)).toBe(version)
        },
    )

    it('drops build metadata', () => {
        expect(squirrelVersion('1.0.0+2026-12-22')).toBe('1.0.0')
        expect(squirrelVersion('1.0.0-beta.10+build.7')).toBe('1.0.0-beta.x10')
    })
})
