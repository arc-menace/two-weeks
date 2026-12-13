import { describe, expect, it } from 'vitest'
import { outboundTarget } from '../.vitepress/theme/analytics'

const ORIGIN = 'https://two-weeks.net'

describe('outboundTarget', () => {
    it('names an external link by host and path, dropping query and fragment', () => {
        expect(outboundTarget('https://github.com/x/y/issues?q=secret#top', ORIGIN)).toBe(
            'github.com/x/y/issues',
        )
    })

    it('skips the site’s own pages, relative or absolute', () => {
        expect(outboundTarget('/guide/', ORIGIN)).toBeNull()
        expect(outboundTarget('#top', ORIGIN)).toBeNull()
        expect(outboundTarget('https://two-weeks.net/privacy', ORIGIN)).toBeNull()
    })

    it('names a mailto link by its address only', () => {
        expect(outboundTarget('mailto:contact@two-weeks.net?subject=hi', ORIGIN)).toBe(
            'mailto:contact@two-weeks.net',
        )
    })

    it('skips other schemes and a missing href', () => {
        expect(outboundTarget('javascript:void 0', ORIGIN)).toBeNull()
        expect(outboundTarget(null, ORIGIN)).toBeNull()
    })
})
