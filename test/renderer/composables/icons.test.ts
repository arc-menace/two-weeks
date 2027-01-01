// The icon registry behind the status icon picker. It globs the whole
// assets/icons folder, so a dropped-in file is choosable and a removed one must
// degrade to "no icon" rather than break a status that still names it. Checked
// against an independent glob of the folder so the registry cannot drift from it.
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { ICON_NAMES, ICONS, iconComponent, searchIcons } from '../../../src/composables/icons'

const files = import.meta.glob('../../../src/assets/icons/*.svg', {
    query: '?url',
    import: 'default',
})
const fileNames = Object.keys(files).map((path) => path.slice(path.lastIndexOf('/') + 1, -4))

describe('the registry', () => {
    it('has an entry for every svg in the icons folder and nothing else', () => {
        expect(fileNames.length).toBeGreaterThan(0)
        expect(Object.keys(ICONS).sort()).toEqual([...fileNames].sort())
    })

    it('names icons by file basename, without folder or extension', () => {
        for (const name of ICON_NAMES) expect(name).toMatch(/^[a-z0-9-]+$/)
        expect(ICON_NAMES).toContain('gear')
    })

    it('lists the names sorted, so the picker is stable', () => {
        expect(ICON_NAMES).toEqual([...ICON_NAMES].sort())
        expect(new Set(ICON_NAMES).size).toBe(ICON_NAMES.length)
    })

    it('resolves every name to a component, and to the same one each time', () => {
        for (const name of ICON_NAMES) {
            const component = iconComponent(name)
            expect(component, name).toBeTypeOf('function')
            expect(iconComponent(name), name).toBe(component)
            expect(ICONS[name], name).toBe(component)
        }
    })

    it('gives each icon its own component', () => {
        expect(new Set(ICON_NAMES.map((name) => ICONS[name])).size).toBe(ICON_NAMES.length)
    })

    it('reads as a plain map of its icons, though each is made on first use', () => {
        expect('gear' in ICONS).toBe(true)
        expect('no-such-icon' in ICONS).toBe(false)
        expect(Object.entries(ICONS).find(([name]) => name === 'gear')?.[1]).toBe(ICONS.gear)
    })

    it('holds components that render an svg', () => {
        const wrapper = mount(ICONS.gear)
        expect(wrapper.find('svg').exists()).toBe(true)
    })

    it("renders the file's viewBox and path, without its license comment", () => {
        const svg = mount(ICONS.house).find('svg')
        expect(svg.attributes('viewbox') ?? svg.attributes('viewBox')).toBe('0 0 512 512')
        expect(svg.find('path').attributes('fill')).toBe('currentColor')
        expect(svg.html()).not.toContain('<!--')
    })

    it('passes class and aria attributes through to the svg', () => {
        const svg = mount(ICONS.gear, { attrs: { class: 'h-4 w-4', 'aria-hidden': 'true' } }).find(
            'svg',
        )
        expect(svg.classes()).toEqual(['h-4', 'w-4'])
        expect(svg.attributes('aria-hidden')).toBe('true')
    })
})

describe('iconComponent', () => {
    it('returns the component for a known name', () => {
        expect(iconComponent('gear')).toBe(ICONS.gear)
    })

    it.each([null, undefined, ''])('is null for %j', (name) => {
        expect(iconComponent(name)).toBeNull()
    })

    it('is null for a name whose file is gone', () => {
        expect(iconComponent('no-such-icon')).toBeNull()
    })

    it('is case-sensitive, like the file names', () => {
        expect(iconComponent('Gear')).toBeNull()
    })

    it.each(['constructor', 'toString', 'hasOwnProperty', '__proto__'])(
        'is null for the inherited property name %j',
        (name) => {
            expect(iconComponent(name)).toBeNull()
        },
    )
})

describe('searchIcons', () => {
    it.each(['', '   '])('returns every icon for %j', (term) => {
        expect(searchIcons(term)).toEqual(ICON_NAMES)
    })

    it('matches a substring of the name', () => {
        const hits = searchIcons('calendar')
        expect(hits).toContain('calendar')
        expect(hits).toContain('calendar-days')
        expect(hits.every((name) => name.includes('calendar'))).toBe(true)
    })

    it('ignores case and surrounding whitespace', () => {
        expect(searchIcons('  CALENDAR ')).toEqual(searchIcons('calendar'))
    })

    it('matches in the middle of a name, not just the start', () => {
        expect(searchIcons('days')).toEqual(['calendar-days'])
    })

    it('returns nothing when no name matches', () => {
        expect(searchIcons('zzz-not-an-icon')).toEqual([])
    })

    it('keeps the sorted order', () => {
        const hits = searchIcons('a')
        expect(hits).toEqual([...hits].sort())
    })

    it('gives only real icons for every match', () => {
        for (const name of searchIcons('e')) expect(iconComponent(name)).not.toBeNull()
    })
})
