import { describe, expect, it } from 'vitest'
import { formatLogLine } from '../../src/shared/logs'

describe('formatLogLine', () => {
    it('pads the level to five and brackets the source', () => {
        const line = formatLogLine({
            id: 1,
            time: '2026-11-10T12:00:00.000Z',
            level: 'info',
            source: 'renderer',
            message: 'hi',
        })
        expect(line).toBe('2026-11-10T12:00:00.000Z INFO  [renderer] hi')
    })
})
