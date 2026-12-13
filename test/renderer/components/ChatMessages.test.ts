// The chat's screen-reader announcement: the finished reply, once, and nothing for a failed one.
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import ChatMessages from '../../../src/components/ui/ChatMessages.vue'

type Message = { id: number; role: 'user' | 'assistant' | 'note'; text: string }

const reply = (id: number, text: string): Message => ({ id, role: 'assistant', text })

function mountChat() {
    return mount(ChatMessages<Message>, {
        props: { messages: [], replying: false },
        global: { stubs: { MarkdownView: true } },
    })
}

/** Two ticks: the watcher's own flush, then the one it waits out between clearing and setting. */
const settle = async () => {
    await nextTick()
    await nextTick()
}

const announced = (wrapper: ReturnType<typeof mountChat>) =>
    wrapper.find('[aria-live="polite"]').text()

describe('ChatMessages announcement', () => {
    it('reads a finished reply, and the same words again for the next one', async () => {
        const wrapper = mountChat()
        await wrapper.setProps({ replying: true, messages: [reply(1, 'Done.')] })
        await wrapper.setProps({ replying: false })
        await settle()
        expect(announced(wrapper)).toBe('Done.')

        await wrapper.setProps({ replying: true, messages: [reply(1, 'Done.'), reply(2, 'Done.')] })
        await nextTick()
        expect(announced(wrapper)).toBe('Done.')
        await wrapper.setProps({ replying: false })
        await nextTick()
        expect(announced(wrapper)).toBe('')
        await nextTick()
        expect(announced(wrapper)).toBe('Done.')
    })

    it('reads nothing when the reply fails partway', async () => {
        const wrapper = mountChat()
        await wrapper.setProps({ replying: true, messages: [reply(1, 'Half a')] })
        await wrapper.setProps({ replying: false, failed: true })
        await settle()

        expect(announced(wrapper)).toBe('')
    })
})
