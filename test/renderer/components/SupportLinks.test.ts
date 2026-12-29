// The support actions shared by Settings > Support and the offer-accepted dialog.
import { mount } from '@vue/test-utils'
import { expect, it } from 'vitest'
import SupportLinks from '../../../src/components/support/SupportLinks.vue'

// covers SET-46
it.each([
    ['Star on GitHub', 'https://github.com/arc-menace/two-weeks'],
    ['Sponsor', 'https://github.com/sponsors/arc-menace'],
    ['Buy me a coffee', 'https://buymeacoffee.com/joehahn'],
])('%s links out to %s', (label, url) => {
    const link = mount(SupportLinks)
        .findAll('a')
        .find((a) => a.text() === label)
    expect(link?.attributes('href')).toBe(url)
    expect(link?.attributes('target')).toBe('_blank')
})
