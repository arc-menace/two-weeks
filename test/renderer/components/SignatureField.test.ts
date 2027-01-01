// Signing a cover letter in the Details panel (sc-792): what each way writes to the front
// matter, and the drawing dialog.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type * as Monaco from 'monaco-editor/editor/editor.api'
import { markRaw } from 'vue'
import * as pad from '../../../src/composables/signaturePad'
import { usePiniaPerTest } from '../helpers/pinia'
import { openConfirms } from '../helpers/popover'

// Monaco's theme service reads matchMedia when it starts.
vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {} }))
const { monaco } = await import('../../../src/composables/monaco')
const { default: DocumentDetailsPanel } =
    await import('../../../src/components/resume/DocumentDetailsPanel.vue')
const { replaceChanged } = await import('../../../src/composables/fileBuffer')

usePiniaPerTest()

const PATH = 'jobs/Acme/Cover Letter'
const letter = (...lines: string[]) =>
    ['---', 'kind: cover-letter', 'name: Jane Doe', ...lines, '---', '', 'Dear', ''].join('\n')

const api = {
    styleOptions: vi.fn(),
    fontPreview: vi.fn(),
    pickSignature: vi.fn(),
    saveSignature: vi.fn(),
    savedSignatures: vi.fn(),
    removeSignature: vi.fn(),
}
let doc: Monaco.editor.ITextModel
let wrapper: VueWrapper

async function mountPanel(content: string) {
    doc.setValue(content)
    wrapper = mount(DocumentDetailsPanel, {
        props: {
            doc: { path: PATH, model: doc, replace: (text: string) => replaceChanged(doc, text) },
        },
        attachTo: document.body,
    })
    const toggle = wrapper.find('button[aria-expanded]')
    if (toggle.attributes('aria-expanded') === 'false') await toggle.trigger('click')
    await flushPromises()
}

beforeEach(() => {
    vi.resetAllMocks()
    api.styleOptions.mockResolvedValue({ fonts: [], systemFonts: [], installedFonts: [] })
    api.fontPreview.mockResolvedValue(null)
    api.savedSignatures.mockResolvedValue([])
    // jsdom has no object URLs.
    URL.createObjectURL = () => 'blob:signature'
    URL.revokeObjectURL = () => {}
    vi.stubGlobal('api', api)
    // jsdom has no dialog methods.
    HTMLDialogElement.prototype.showModal = function () {
        this.open = true
    }
    HTMLDialogElement.prototype.close = function () {
        this.open = false
        this.dispatchEvent(new Event('close'))
    }
    // Raw, as openDocuments keeps them: a reactive Monaco model hangs the renderer.
    doc = markRaw(monaco.editor.createModel('', 'markdown'))
})

afterEach(() => {
    wrapper.unmount()
    doc.dispose()
})

const group = (label: string) => wrapper.find(`[role="radiogroup"][aria-label="${label}"]`)
function radio(label: string, name: string) {
    const found = group(label)
        .findAll('[role="radio"]')
        .find((r) => (r.attributes('aria-label') ?? r.text()) === name)
    if (!found) throw new Error(`No "${name}" in "${label}"`)
    return found
}
const button = (text: string) => {
    const found = wrapper.findAll('button').find((b) => b.text() === text)
    if (!found) throw new Error(`No button "${text}"`)
    return found
}
async function click(target: { trigger: (event: string) => Promise<void> }) {
    await target.trigger('click')
    await flushPromises()
}
const checked = (label: string) =>
    group(label)
        .findAll('[aria-checked="true"]')
        .map((r) => r.attributes('aria-label') ?? r.text())

describe('where it shows (RES-385)', () => {
    it('is only for cover letters', async () => {
        await mountPanel(letter().replace('cover-letter', 'resume'))
        expect(group('Signature').exists()).toBe(false)
    })

    it('starts at None, with no size to pick', async () => {
        await mountPanel(letter())
        expect(checked('Signature')).toEqual(['None'])
        expect(group('Signature size').exists()).toBe(false)
    })
})

describe('typed (RES-386)', () => {
    it('signs in the first font, and each font shows the name', async () => {
        await mountPanel(letter())
        await click(radio('Signature', 'Typed'))

        expect(doc.getValue()).toBe(letter('signature-font: Herr Von Muellerhoff'))
        expect(radio('Handwriting', 'Sacramento').text()).toBe('Jane Doe')

        await click(radio('Handwriting', 'Sacramento'))
        expect(doc.getValue()).toBe(letter('signature-font: Sacramento'))
        expect(checked('Handwriting')).toEqual(['Sacramento'])
    })

    it('asks for a name when there is none', async () => {
        await mountPanel('---\nkind: cover-letter\nsignature-font: Sacramento\n---\n')
        expect(wrapper.text()).toContain('Add your name above to sign with it.')
    })
})

describe('signing with other text (RES-396)', () => {
    const box = () => wrapper.find<HTMLInputElement>('input[aria-label="Signature text"]')
    const same = () => wrapper.find<HTMLInputElement>('fieldset input[type="checkbox"]')
    const FONT = 'signature-font: Sacramento'

    it('mirrors the name until "Same as name" is unchecked', async () => {
        await mountPanel(letter(FONT))
        expect(same().element.checked).toBe(true)
        expect(box().element.disabled).toBe(true)
        expect(box().element.value).toBe('Jane Doe')

        await same().setValue(false)
        expect(box().element.disabled).toBe(false)
        expect(box().element.value).toBe('Jane Doe')
        await box().trigger('focusout')
        expect(doc.getValue()).toBe(letter(FONT))

        await box().trigger('focusin')
        await box().setValue('Janie D')
        await box().trigger('focusout')
        expect(doc.getValue()).toBe(letter(FONT, 'signature-text: Janie D'))
        expect(radio('Handwriting', 'Sacramento').text()).toBe('Janie D')
    })

    it('follows a changed name until something is typed', async () => {
        await mountPanel(letter(FONT))
        await same().setValue(false)
        const renamed = letter(FONT).replace('Jane Doe', 'Janet Roe')
        doc.setValue(renamed)
        await flushPromises()
        expect(box().element.value).toBe('Janet Roe')
        await box().trigger('focusin')
        await box().trigger('focusout')
        expect(doc.getValue()).toBe(renamed)
    })

    it('goes back to the name when checked again, or left empty', async () => {
        const signed = letter(FONT, 'signature-text: Janie D')
        await mountPanel(signed)
        expect(same().element.checked).toBe(false)
        expect(box().element.value).toBe('Janie D')

        await same().setValue(true)
        expect(doc.getValue()).toBe(letter(FONT))
        expect(box().element.value).toBe('Jane Doe')

        doc.setValue(signed)
        await flushPromises()
        expect(same().element.checked).toBe(false)
        await box().trigger('focusin')
        await box().setValue('')
        await box().trigger('keydown', { key: 'Enter' })
        expect(doc.getValue()).toBe(letter(FONT))
        expect(box().element.disabled).toBe(false)
    })

    it('goes with the font when an image takes over', async () => {
        await mountPanel(letter(FONT, 'signature-text: Janie D'))
        await click(radio('Signature', 'Image'))
        api.pickSignature.mockResolvedValueOnce('signature.png')
        await click(button('Choose image…'))
        expect(doc.getValue()).toBe(letter('signature-image: signature.png'))
    })
})

describe('an image (RES-387)', () => {
    it('writes nothing until there is one, then takes over from the font', async () => {
        const before = letter('signature-font: Sacramento')
        await mountPanel(before)
        await click(radio('Signature', 'Image'))
        expect(checked('Signature')).toEqual(['Image'])

        api.pickSignature.mockResolvedValueOnce(null)
        await click(button('Choose image…'))
        expect(doc.getValue()).toBe(before)

        api.pickSignature.mockResolvedValueOnce('signature.png')
        await click(button('Choose image…'))
        expect(api.pickSignature).toHaveBeenCalledWith(PATH)
        expect(doc.getValue()).toBe(letter('signature-image: signature.png'))
        expect(wrapper.text()).toContain('signature.png')
    })

    it('keeps the font and text when "Typed" is picked again without one', async () => {
        const signed = letter('signature-font: Sacramento', 'signature-text: Joe')
        await mountPanel(signed)
        await click(radio('Signature', 'Image'))
        await click(radio('Signature', 'Typed'))
        expect(checked('Signature')).toEqual(['Typed'])
        expect(doc.getValue()).toBe(signed)
    })

    it('stays picked while the letter is edited', async () => {
        await mountPanel(letter())
        await click(radio('Signature', 'Image'))
        doc.setValue(`${letter()}More\n`)
        await flushPromises()
        expect(checked('Signature')).toEqual(['Image'])
    })

    it('says why an image was refused', async () => {
        await mountPanel(letter())
        await click(radio('Signature', 'Image'))
        api.pickSignature.mockRejectedValueOnce(new Error('too big'))
        await click(button('Choose image…'))
        expect(wrapper.find('[role="alert"]').text()).toBe('too big')
    })
})

describe('saved signatures (RES-394)', () => {
    const labelled = (label: string) => wrapper.find(`button[aria-label="${label}"]`)
    const saved = (n: number, used = false) => ({
        name: `signature-${n}.png`,
        bytes: new Uint8Array([n]),
        used,
    })

    it('signs with one, and lists a new one once it is used', async () => {
        api.savedSignatures.mockResolvedValue([saved(1)])
        await mountPanel(letter())
        await click(radio('Signature', 'Image'))
        expect(labelled('Use saved signature 2').exists()).toBe(false)

        api.saveSignature.mockResolvedValue('signature.png')
        await click(labelled('Use saved signature 1'))
        expect(api.saveSignature).toHaveBeenCalledWith(PATH, new Uint8Array([1]))
        expect(doc.getValue()).toBe(letter('signature-image: signature.png'))

        api.savedSignatures.mockResolvedValue([saved(2), saved(1)])
        api.pickSignature.mockResolvedValueOnce('signature-2.png')
        await click(button('Choose image…'))
        expect(labelled('Use saved signature 2').exists()).toBe(true)
    })

    it('marks the one the letter uses, following the front matter (RES-398)', async () => {
        api.savedSignatures.mockImplementation((_path: string, image: string) =>
            Promise.resolve([
                saved(1, image === 'signature.png'),
                saved(2, image === 'signature-2.png'),
            ]),
        )
        const current = () =>
            wrapper.findAll('button[aria-current="true"]').map((b) => b.attributes('aria-label'))
        await mountPanel(letter('signature-image: signature.png'))
        expect(api.savedSignatures).toHaveBeenCalledWith(PATH, 'signature.png')
        expect(current()).toEqual(['Use saved signature 1'])

        api.saveSignature.mockResolvedValue('signature-2.png')
        await click(labelled('Use saved signature 2'))
        expect(current()).toEqual(['Use saved signature 2'])

        // As undo does
        doc.setValue(letter('signature-image: signature.png'))
        await flushPromises()
        expect(current()).toEqual(['Use saved signature 1'])
    })

    it('moves focus to the next one after a delete, then to "Choose image…"', async () => {
        api.savedSignatures.mockResolvedValue([saved(1), saved(2)])
        await mountPanel(letter('signature-image: signature.png'))
        api.savedSignatures.mockResolvedValue([saved(2)])
        await openConfirms(wrapper)
        await click(button('Remove'))
        expect(document.activeElement).toBe(labelled('Use saved signature 1').element)
        api.savedSignatures.mockResolvedValue([])
        await openConfirms(wrapper)
        await click(button('Remove'))
        expect(document.activeElement).toBe(button('Choose image…').element)
    })

    it('drops a load error once the list loads', async () => {
        api.savedSignatures.mockRejectedValueOnce(new Error('folder locked'))
        await mountPanel(letter('signature-image: signature.png'))
        expect(wrapper.find('[role="alert"]').text()).toBe('folder locked')
        api.pickSignature.mockResolvedValueOnce('signature-2.png')
        await click(button('Choose image…'))
        expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    })

    it('removes one after asking, and leaves the letter signed', async () => {
        api.savedSignatures.mockResolvedValue([saved(1)])
        const signed = letter('signature-image: signature.png')
        await mountPanel(signed)
        api.savedSignatures.mockResolvedValue([])
        await openConfirms(wrapper)
        expect(wrapper.text()).toContain('Letters signed with it stay signed.')
        await click(button('Remove'))

        expect(api.removeSignature).toHaveBeenCalledWith('signature-1.png')
        expect(labelled('Use saved signature 1').exists()).toBe(false)
        expect(doc.getValue()).toBe(signed)
    })
})

describe('size and none (RES-389)', () => {
    it('writes a size other than medium, and None takes out every key', async () => {
        await mountPanel(letter('signature-font: Sacramento'))
        expect(checked('Signature size')).toEqual(['Medium'])

        await click(radio('Signature size', 'Large'))
        expect(doc.getValue()).toBe(letter('signature-font: Sacramento', 'signature-size: large'))
        await click(radio('Signature size', 'Medium'))
        expect(doc.getValue()).toBe(letter('signature-font: Sacramento'))

        await click(radio('Signature size', 'Small'))
        await click(radio('Signature', 'None'))
        expect(doc.getValue()).toBe(letter())
    })

    it('changes nothing while the front matter does not parse', async () => {
        const broken = '---\nkind: cover-letter\nname: [Jane\n---\n'
        await mountPanel(letter())
        doc.setValue(broken)
        await flushPromises()
        // The kind can't be read either, so there may be no field at all.
        if (group('Signature').exists()) await click(radio('Signature', 'Typed'))
        expect(doc.getValue()).toBe(broken)
    })
})

describe('closing position (RES-393)', () => {
    it('is written unless below the text, and only offered on a cover letter', async () => {
        await mountPanel(letter())
        expect(checked('Closing position')).toEqual(['Below the text'])

        await click(radio('Closing position', 'Bottom right'))
        expect(doc.getValue()).toBe(letter('closing-position: bottom-right'))
        expect(checked('Closing position')).toEqual(['Bottom right'])

        await click(radio('Closing position', 'Below the text'))
        expect(doc.getValue()).toBe(letter())

        doc.setValue(letter().replace('cover-letter', 'resume'))
        await flushPromises()
        expect(group('Closing position').exists()).toBe(false)
    })
})

describe('drawing (RES-388)', () => {
    const PNG = new Uint8Array([1, 2, 3])
    const canvas = () => wrapper.find('canvas')
    const isOpen = () => wrapper.find('dialog').element.open

    function point(type: string, x: number, y: number, pointerId = 1) {
        const event = new MouseEvent(type, { clientX: x, clientY: y, button: 0 })
        Object.assign(event, { pointerId, pointerType: 'mouse', pressure: 0.5 })
        canvas().element.dispatchEvent(event)
    }

    beforeEach(async () => {
        vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
        // Shown at half the pad's own size.
        vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockReturnValue(
            new DOMRect(10, 10, pad.PAD.width / 2, pad.PAD.height / 2),
        )
        await mountPanel(letter())
        await click(radio('Signature', 'Image'))
        await click(button('Draw…'))
    })

    async function draw() {
        point('pointerdown', 10, 10)
        point('pointermove', 60, 35)
        // A palm resting on the pad
        point('pointermove', 200, 90, 2)
        point('pointerup', 60, 35)
        point('pointermove', 100, 100)
        await flushPromises()
    }

    it("saves one pointer's strokes and signs the letter with them", async () => {
        const png = vi.spyOn(pad, 'signaturePng').mockResolvedValue(PNG)
        api.saveSignature.mockResolvedValue('signature.png')
        expect(button('Use signature').attributes()).toHaveProperty('disabled')

        await draw()
        await wrapper.find('dialog form').trigger('submit')
        await flushPromises()

        expect(png).toHaveBeenCalledWith([
            [
                { x: 0, y: 0, pressure: 0.5 },
                { x: 100, y: 50, pressure: 0.5 },
            ],
        ])
        expect(api.saveSignature).toHaveBeenCalledWith(PATH, PNG)
        expect(doc.getValue()).toBe(letter('signature-image: signature.png'))
        expect(isOpen()).toBe(false)
    })

    it('keeps the drawing open with the reason when it fails to save', async () => {
        vi.spyOn(pad, 'signaturePng').mockResolvedValue(PNG)
        api.saveSignature.mockRejectedValue(new Error('disk full'))
        await draw()
        await wrapper.find('dialog form').trigger('submit')
        await flushPromises()

        expect(wrapper.find('dialog [role="alert"]').text()).toBe('disk full')
        expect(isOpen()).toBe(true)
        expect(doc.getValue()).toBe(letter())
    })

    it('Cancel while it saves signs nothing', async () => {
        vi.spyOn(pad, 'signaturePng').mockResolvedValue(PNG)
        const saving = Promise.withResolvers<string>()
        api.saveSignature.mockReturnValue(saving.promise)
        await draw()
        await wrapper.find('dialog form').trigger('submit')
        await flushPromises()
        await click(button('Cancel'))
        saving.resolve('signature.png')
        await flushPromises()

        expect(api.saveSignature).toHaveBeenCalled()
        expect(doc.getValue()).toBe(letter())
    })

    it('Clear starts over and Cancel changes nothing', async () => {
        await draw()
        await click(button('Clear'))
        expect(button('Use signature').attributes()).toHaveProperty('disabled')

        await click(button('Cancel'))
        expect(isOpen()).toBe(false)
        expect(doc.getValue()).toBe(letter())
    })
})
