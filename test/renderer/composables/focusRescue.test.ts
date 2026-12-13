// Focus that the removal of its element drops on <body> goes to the fallback instead.
import { afterEach, describe, expect, it } from 'vitest'
import { installFocusRescue } from '../../../src/composables/focusRescue'

let uninstall: () => void = () => {}

afterEach(() => {
    uninstall()
    document.body.replaceChildren()
})

/** Two tasks: the rescue defers its check by one, scheduled from a microtask after the removal. */
const settle = () => new Promise((resolve) => setTimeout(() => setTimeout(resolve)))

function setup() {
    const main = document.createElement('main')
    main.tabIndex = -1
    const button = document.createElement('button')
    main.append(button)
    document.body.append(main)
    uninstall = installFocusRescue(() => main)
    return { main, button }
}

describe('installFocusRescue', () => {
    it('hands focus to the fallback when the focused element is removed', async () => {
        const { main, button } = setup()
        button.focus()

        button.remove()
        await settle()

        expect(document.activeElement).toBe(main)
    })

    it('leaves a blur onto <body> alone while the element is still there', async () => {
        const { button } = setup()
        button.focus()

        button.blur()
        document.body.append(document.createElement('div'))
        await settle()

        expect(document.activeElement).toBe(document.body)
    })

    it('forgets the element after a blur onto <body>, so its later removal moves nothing', async () => {
        const { button } = setup()
        button.focus()
        button.blur()
        await settle()

        button.remove()
        await settle()

        expect(document.activeElement).toBe(document.body)
    })

    it('lets a component that moves the focus itself go first', async () => {
        const { main, button } = setup()
        const next = document.createElement('button')
        main.append(next)
        button.focus()

        button.remove()
        next.focus()
        await settle()

        expect(document.activeElement).toBe(next)
    })
})
