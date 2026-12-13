// An application question's answer box and its limit controls (sc-429): the
// counter, highlighting past the limit, blocking at it, and the limit's own
// switch, number and mode.
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { nextTick, ref } from 'vue'
import QuestionAnswerField from '../../../src/components/application/QuestionAnswerField.vue'
import QuestionLimitControls from '../../../src/components/application/QuestionLimitControls.vue'
import SelectField from '../../../src/components/ui/SelectField.vue'

let wrapper: VueWrapper

afterEach(() => wrapper.unmount())

function mountField(answer: string, props: { limit: number | null; block?: boolean }) {
    const model = ref(answer)
    wrapper = mount(QuestionAnswerField, {
        props: {
            id: 'answer',
            ...props,
            modelValue: answer,
            'onUpdate:modelValue': (v: string) => {
                model.value = v
                void wrapper.setProps({ modelValue: v })
            },
        },
    })
    return model
}

const counter = () => wrapper.get('#answer-count')
const textarea = () => wrapper.get('textarea')
// Raw text: .text() trims, and the leading space is one of the marked characters.
const highlighted = () => wrapper.get('mark').element.textContent

describe('the counter', () => {
    it('reads the count alone with no limit', () => {
        mountField('Hello', { limit: null })
        expect(counter().text()).toBe('5 characters')
        expect(textarea().attributes('maxlength')).toBeUndefined()
    })

    it('reads the count against the limit, plain while within it', () => {
        mountField('Hello', { limit: 10 })
        expect(counter().text()).toBe('5 / 10')
        expect(counter().classes()).not.toContain('text-danger')
        expect(textarea().attributes('aria-invalid')).toBeUndefined()
    })

    it('follows typing', async () => {
        mountField('', { limit: 10 })
        await textarea().setValue('a b\nc')
        expect(counter().text()).toBe('5 / 10')
    })
})

describe('highlighting past the limit', () => {
    it('marks only the characters past it, and turns the counter and box red', () => {
        mountField('Hello world', { limit: 5 })
        expect(highlighted()).toBe(' world')
        expect(counter().text()).toBe('11 / 5')
        expect(counter().classes()).toContain('text-danger')
        expect(textarea().classes()).toContain('tw-field--error')
        expect(textarea().attributes('aria-invalid')).toBe('true')
    })

    it('lets typing go past the limit', () => {
        mountField('Hello', { limit: 5 })
        expect(textarea().attributes('maxlength')).toBeUndefined()
    })

    it('marks nothing with no limit or within it', () => {
        mountField('Hello world', { limit: null })
        expect(highlighted()).toBe('')
    })
})

describe('blocking at the limit', () => {
    it('stops typing at the limit through maxlength', () => {
        mountField('Hi', { limit: 5, block: true })
        expect(textarea().attributes('maxlength')).toBe('5')
    })

    it('keeps an answer already over the limit, red, rather than cutting it', () => {
        mountField('Hello world', { limit: 5, block: true })
        expect((textarea().element as HTMLTextAreaElement).value).toBe('Hello world')
        expect(counter().classes()).toContain('text-danger')
    })

    it('blocks nothing with the limit off', () => {
        mountField('Hi', { limit: null, block: true })
        expect(textarea().attributes('maxlength')).toBeUndefined()
    })
})

describe('the limit controls', () => {
    function mountControls(start: { limit: number | null; block: boolean }) {
        const limit = ref(start.limit)
        const block = ref(start.block)
        wrapper = mount(QuestionLimitControls, {
            props: {
                id: 'q',
                limit: start.limit,
                block: start.block,
                'onUpdate:limit': (v: number | null) => {
                    limit.value = v
                    void wrapper.setProps({ limit: v })
                },
                'onUpdate:block': (v: boolean) => {
                    block.value = v
                    void wrapper.setProps({ block: v })
                },
            },
        })
        return { limit, block }
    }

    const toggle = () => wrapper.get('[role="switch"]')
    const number = () => wrapper.find('input[type="number"]')

    it('starts off, with no number or mode', () => {
        mountControls({ limit: null, block: false })
        expect(toggle().attributes('aria-checked')).toBe('false')
        expect(number().exists()).toBe(false)
        expect(wrapper.findComponent(SelectField).exists()).toBe(false)
    })

    it('turns on at 500, highlighting, and off again', async () => {
        const { limit } = mountControls({ limit: null, block: false })
        await toggle().trigger('click')
        expect(limit.value).toBe(500)
        expect((number().element as HTMLInputElement).value).toBe('500')
        expect(wrapper.findComponent(SelectField).props('modelValue')).toBe('highlight')

        await toggle().trigger('click')
        expect(limit.value).toBeNull()
    })

    it('takes a typed limit, and keeps the last good one while the box is wrong', async () => {
        const { limit } = mountControls({ limit: 500, block: false })
        await number().setValue('250')
        expect(limit.value).toBe(250)

        await number().setValue('0')
        await nextTick()
        expect(limit.value).toBe(250)
        expect(wrapper.text()).toContain('Use a whole number from 1 to 50,000.')
    })

    it('switches to blocking through the mode picker', async () => {
        const { block } = mountControls({ limit: 500, block: false })
        wrapper.findComponent(SelectField).vm.$emit('update:modelValue', 'block')
        await nextTick()
        expect(block.value).toBe(true)
    })
})
