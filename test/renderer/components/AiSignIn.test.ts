// The sign-in card for a provider that isn't signed in (sc-391): its steps, the code box, errors
// and cancel, and when onboarding shows it.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AiSignIn from '../../../src/components/ui/AiSignIn.vue'
import AiChatSignIn from '../../../src/components/ui/AiChatSignIn.vue'
import AiFeaturesStep from '../../../src/components/onboarding/AiFeaturesStep.vue'
import { fakeApi, type FakeApi } from '../helpers/api'
import { buildAiProvider } from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'
import { useDeviceSettingsStore } from '../../../src/store/deviceSettings'

usePiniaPerTest()

const URL = 'https://claude.com/cai/oauth/authorize?state=abc'

let api: FakeApi
let wrapper: VueWrapper
let finish: { resolve: () => void; reject: (err: Error) => void }

beforeEach(() => {
    api = fakeApi()
    api.startAiSignIn.mockResolvedValue({ url: URL, takesCode: true, opensPage: true })
    api.finishAiSignIn.mockImplementation(
        () => new Promise<void>((resolve, reject) => (finish = { resolve, reject })),
    )
    api.sendAiSignInCode.mockResolvedValue(undefined)
    api.cancelAiSignIn.mockResolvedValue(undefined)
})

afterEach(() => {
    vi.restoreAllMocks()
    wrapper.unmount()
})

const button = (label: string) => wrapper.findAll('button').find((b) => b.text() === label)
const codeBox = () => wrapper.find('input')

async function mountCard() {
    wrapper = mount(AiSignIn, {
        props: { provider: buildAiProvider({ signedIn: false }) },
    })
    await flushPromises()
}

async function startSignIn() {
    await mountCard()
    await button('Sign in')!.trigger('click')
    await flushPromises()
}

describe('signing in', () => {
    it('says the provider is signed out and offers "Sign in"', async () => {
        await mountCard()
        expect(wrapper.text()).toContain("Claude Code isn't signed in")
        expect(wrapper.text()).toContain('Signing in opens your browser.')
        expect(button('Sign in')).toBeDefined()
    })

    it('"Sign in" starts the sign-in and shows the page link and the code box', async () => {
        const open = vi.spyOn(window, 'open').mockReturnValue(null)
        await startSignIn()
        // The CLI opened the page already.
        expect(open).not.toHaveBeenCalled()
        expect(api.startAiSignIn).toHaveBeenCalledWith('claude')
        expect(wrapper.text()).toContain('Finish signing in in your browser.')
        expect(wrapper.find('a').text()).toBe('Open the sign-in page')
        expect(wrapper.find('a').attributes('href')).toBe(URL)
        expect(wrapper.text()).toContain('If the page shows a code, paste it here')
    })

    it('shows "Opening the sign-in page…" with Cancel until the page is known', async () => {
        api.startAiSignIn.mockReturnValue(new Promise(() => {}))
        await mountCard()
        await button('Sign in')!.trigger('click')
        expect(wrapper.text()).toContain('Opening the sign-in page…')
        await button('Cancel')!.trigger('click')
        expect(api.cancelAiSignIn).toHaveBeenCalledWith('claude')
        expect(button('Sign in')).toBeDefined()
    })

    it('emits signedIn once the sign-in finishes', async () => {
        await startSignIn()
        finish.resolve()
        await flushPromises()
        expect(wrapper.emitted('signedIn')).toHaveLength(1)
    })

    it('a failure shows its reason over "Sign in"', async () => {
        await startSignIn()
        finish.reject(new Error("Couldn't sign in: network down"))
        await flushPromises()
        expect(wrapper.find('[role="alert"]').text()).toContain("Couldn't sign in: network down")
        expect(button('Sign in')).toBeDefined()
    })

    it('Cancel goes back to "Sign in" and ignores the cancelled run', async () => {
        await startSignIn()
        await button('Cancel')!.trigger('click')
        expect(api.cancelAiSignIn).toHaveBeenCalledWith('claude')
        finish.reject(new Error("Couldn't sign in: Sign-in cancelled."))
        await flushPromises()
        expect(button('Sign in')).toBeDefined()
        expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    })

    it('leaving mid sign-in cancels it', async () => {
        await startSignIn()
        wrapper.unmount()
        expect(api.cancelAiSignIn).toHaveBeenCalledWith('claude')
        await mountCard()
    })
})

describe('the code box', () => {
    it('"Submit code" is disabled while the box is blank', async () => {
        await startSignIn()
        expect(button('Submit code')!.attributes('disabled')).toBeDefined()
        await codeBox().setValue('  ')
        expect(button('Submit code')!.attributes('disabled')).toBeDefined()
    })

    it('"Submit code" sends the pasted code', async () => {
        await startSignIn()
        await codeBox().setValue('abc#def')
        await button('Submit code')!.trigger('click')
        expect(api.sendAiSignInCode).toHaveBeenCalledWith('claude', 'abc#def')
    })

    it('Enter in the box submits too', async () => {
        await startSignIn()
        await codeBox().setValue('abc#def')
        await wrapper.find('form').trigger('submit')
        expect(api.sendAiSignInCode).toHaveBeenCalledWith('claude', 'abc#def')
    })
})

describe('a provider whose page never shows a code', () => {
    it('opens the page itself, and shows its link and Cancel but no code box', async () => {
        api.startAiSignIn.mockResolvedValue({ url: URL, takesCode: false, opensPage: false })
        const open = vi.spyOn(window, 'open').mockReturnValue(null)
        await startSignIn()
        expect(open).toHaveBeenCalledWith(URL, '_blank', 'noopener')
        expect(wrapper.text()).toContain('Finish signing in in your browser.')
        expect(wrapper.find('a').attributes('href')).toBe(URL)
        expect(codeBox().exists()).toBe(false)
        expect(button('Submit code')).toBeUndefined()
        await button('Cancel')!.trigger('click')
        expect(api.cancelAiSignIn).toHaveBeenCalledWith('claude')
    })
})

describe('in onboarding', () => {
    async function mountStep(signedIn: boolean | null, canSignIn = true) {
        wrapper = mount(AiFeaturesStep, {
            props: {
                providers: [buildAiProvider({ signedIn, canSignIn })],
                aiEnabled: true,
                aiProvider: 'claude',
            },
        })
        await flushPromises()
    }

    it('shows the card under the picked provider when it is signed out', async () => {
        await mountStep(false)
        expect(wrapper.text()).toContain("Claude Code isn't signed in")
    })

    it('hides it when signed in, when the provider can not tell, or can not sign in here', async () => {
        for (const [signedIn, canSignIn] of [
            [true, true],
            [null, true],
            [false, false],
        ] as const) {
            await mountStep(signedIn, canSignIn)
            expect(wrapper.text()).not.toContain("isn't signed in")
            wrapper.unmount()
        }
        await mountStep(true)
    })

    it('a finished sign-in asks the page to check again', async () => {
        await mountStep(false)
        await button('Sign in')!.trigger('click')
        await flushPromises()
        finish.resolve()
        await flushPromises()
        expect(wrapper.emitted('refresh')).toHaveLength(1)
    })
})

describe('in a chat (AiChatSignIn)', () => {
    async function mountChatCard(canSignIn = true) {
        useDeviceSettingsStore().aiProviders = [buildAiProvider({ signedIn: true, canSignIn })]
        wrapper = mount(AiChatSignIn)
        await flushPromises()
    }

    it("offers the active provider's sign-in, whatever its last known state", async () => {
        await mountChatCard()
        expect(wrapper.text()).toContain("Claude Code isn't signed in")
        expect(button('Sign in')).toBeDefined()
    })

    it('says "Signed in to <provider>." once the sign-in finishes', async () => {
        await mountChatCard()
        await button('Sign in')!.trigger('click')
        await flushPromises()
        finish.resolve()
        await flushPromises()
        expect(wrapper.text()).toBe('Signed in to Claude Code.')
        // The chat stops its session on this, so the next message runs on the new login.
        expect(wrapper.emitted('signedIn')).toHaveLength(1)
    })

    it('shows nothing for a provider the app can not sign in', async () => {
        await mountChatCard(false)
        expect(wrapper.text()).toBe('')
    })
})
