<template>
    <fieldset class="m-0 flex min-w-0 flex-col items-start gap-2 border-0 p-0">
        <legend class="text-ink mb-1.5 p-0 font-medium">
            {{ $t('resume.signatureField.title') }}
        </legend>
        <SegmentedControl
            :model-value="way"
            :options="ways"
            :label="$t('resume.signatureField.title')"
            segment-class="px-3 py-1 text-xs"
            @update:model-value="pickWay"
        />

        <template v-if="way === 'typed'">
            <div class="flex w-full flex-wrap items-center gap-x-4 gap-y-2">
                <input
                    ref="textInput"
                    :value="custom ? draft : name"
                    :aria-label="$t('resume.signatureField.text')"
                    autocomplete="off"
                    class="tw-field text-ink placeholder:text-ink-faint bg-card h-9 w-64 max-w-full min-w-0 rounded-lg border-[1px] border-solid px-3 text-sm transition-colors disabled:opacity-50"
                    :placeholder="custom ? name : ''"
                    :disabled="locked || !custom"
                    @input="type(($event.target as HTMLInputElement).value)"
                    @focusin="editing = true"
                    @focusout="commitText(true)"
                    @keydown.enter="commitText(false)"
                />
                <label class="text-ink flex cursor-pointer items-center gap-2 text-sm">
                    <input
                        type="checkbox"
                        class="accent-brand-500"
                        :checked="!custom"
                        :disabled="locked"
                        @change="setSameAsName(($event.target as HTMLInputElement).checked)"
                    />
                    {{ $t('resume.signatureField.sameAsName') }}
                </label>
            </div>
            <p v-if="!name.trim() && !shown.text" class="text-ink-soft m-0 text-xs">
                {{ $t('resume.signatureField.needsName') }}
            </p>
            <div
                role="radiogroup"
                class="grid w-full grid-cols-1 gap-2 @min-[480px]:grid-cols-2"
                :aria-label="$t('resume.signatureField.font')"
            >
                <button
                    v-for="(font, i) in SIGNATURE_FONTS"
                    :key="font"
                    type="button"
                    role="radio"
                    class="bg-card text-ink h-14 min-w-0 cursor-pointer truncate rounded-lg border-[1px] border-solid px-3 text-2xl disabled:cursor-default disabled:opacity-40"
                    :class="
                        font === shown.font
                            ? 'border-brand-500 ring-brand-500 ring-1'
                            : 'border-line-strong'
                    "
                    :style="{ fontFamily: previewFamily(font) }"
                    :aria-checked="font === shown.font"
                    :aria-label="font"
                    :title="font"
                    :tabindex="fontRow.tabStop.value === i ? 0 : -1"
                    :disabled="locked"
                    @click="pickFont(font)"
                    @keydown="fontRow.onKey"
                >
                    {{ shown.text || name.trim() || font }}
                </button>
            </div>
        </template>

        <div
            v-else-if="way === 'image'"
            data-focus-list
            class="flex w-full min-w-0 flex-col items-start gap-2"
        >
            <SavedSignatures
                ref="saved"
                :path="path"
                :image="shown.image"
                :disabled="locked || busy"
                @pick="useSaved"
            />
            <div class="flex max-w-full flex-wrap items-center gap-2">
                <AppButton
                    variant="tonal"
                    size="small"
                    data-focus-fallback
                    :disabled="locked || busy"
                    @click="chooseImage"
                >
                    {{ $t('resume.signatureField.chooseImage') }}
                </AppButton>
                <AppButton
                    variant="tonal"
                    size="small"
                    :disabled="locked || busy"
                    @click="pad?.open()"
                >
                    {{ $t('resume.signatureField.draw') }}
                </AppButton>
                <span v-if="shown.image" class="text-ink-soft min-w-0 truncate text-xs">
                    {{ shown.image }}
                </span>
            </div>
            <p class="text-ink-soft m-0 text-xs">{{ $t('resume.signatureField.imageHint') }}</p>
        </div>

        <p v-if="error" class="text-danger m-0" role="alert">{{ error }}</p>

        <template v-if="shown.font || shown.image">
            <SegmentedControl
                :model-value="shown.size"
                :options="sizes"
                :label="$t('resume.signatureField.size')"
                segment-class="px-3 py-1 text-xs"
                @update:model-value="(size) => write({ ...shown, size })"
            />
            <p class="text-ink-soft m-0 text-xs">{{ $t('resume.signatureField.templateHint') }}</p>
        </template>
        <SignaturePadDialog ref="pad" :save="saveDrawing" @saved="useImage" />
    </fieldset>
</template>

<script setup lang="ts">
// How a cover letter is signed (sc-792), in the Details panel: a handwriting font, or an
// image picked or drawn. Main puts an image in the letter's folder; what the letter uses is front matter.
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { useBusy } from '../../composables/busy'
import { loadFontPreviews, previewFamily } from '../../composables/fontPreviews'
import { useRovingRadio } from '../../composables/rovingFocus'
import { t } from '../../i18n'
import { SIGNATURE_FONTS, SIGNATURE_SIZES, type Signature } from '../../shared/signature'
import AppButton from '../ui/AppButton.vue'
import SegmentedControl from '../ui/SegmentedControl.vue'
import type { SegmentedOption } from '../ui/segmentedOption'
import SavedSignatures from './SavedSignatures.vue'
import SignaturePadDialog from './SignaturePadDialog.vue'

const props = defineProps<{
    /** The letter's folder. */
    path: string
    name: string
    signature: Signature
    locked: boolean
}>()
const emit = defineEmits<{ change: [signature: Signature] }>()

type Way = 'none' | 'typed' | 'image'
const ways = computed((): SegmentedOption<Way>[] => [
    { value: 'none', label: t('resume.signatureField.none') },
    { value: 'typed', label: t('resume.signatureField.typed') },
    { value: 'image', label: t('resume.signatureField.image') },
])
const sizes = computed(() =>
    SIGNATURE_SIZES.map((value) => ({ value, label: t(`resume.signatureField.${value}`) })),
)

const shown = computed(() => props.signature)
const written = computed<Way>(() =>
    shown.value.image ? 'image' : shown.value.font ? 'typed' : 'none',
)
/** "Image" picked with no image yet, which the front matter can't say. */
const choosing = ref(false)
watch([written, () => props.path], () => (choosing.value = false))
const way = computed<Way>(() => (choosing.value ? 'image' : written.value))

const { busy, error, run } = useBusy()
const pad = useTemplateRef<InstanceType<typeof SignaturePadDialog>>('pad')
const saved = useTemplateRef<InstanceType<typeof SavedSignatures>>('saved')

function write(next: Signature) {
    if (!props.locked) emit('change', next)
}

function pickWay(next: Way) {
    if (props.locked || next === way.value) return
    error.value = null
    choosing.value = next === 'image'
    // Back from "Image" with none picked: the letter still says this way.
    if (next === written.value) return
    if (next === 'typed') write({ ...shown.value, font: SIGNATURE_FONTS[0], text: '', image: '' })
    if (next === 'none') write({ ...shown.value, font: '', image: '' })
}

/** Signing with something other than the name. Kept apart from the text, which is blank until typed. */
const custom = ref(false)
const draft = ref('')
const editing = ref(false)
/** The box holds something typed, not the name it started from. */
let typed = false
const textInput = useTemplateRef<HTMLInputElement>('textInput')
watch(
    [() => props.path, () => shown.value.text],
    ([path, text], [before]) => {
        if (editing.value && path === before) return
        draft.value = text
        if (path !== before || text) custom.value = !!text
    },
    { immediate: true },
)

watch(
    () => props.name,
    (name) => {
        if (custom.value && !typed && !shown.value.text) draft.value = name
    },
)

function type(value: string) {
    draft.value = value
    typed = true
}

async function setSameAsName(same: boolean) {
    custom.value = !same
    typed = false
    if (same) {
        if (shown.value.text) write({ ...shown.value, text: '' })
        return
    }
    // A start to change from, not written until it is changed.
    draft.value = props.name
    await nextTick()
    textInput.value?.select()
}

function commitText(leaving: boolean) {
    if (leaving) editing.value = false
    if (!typed) return
    typed = false
    const text = draft.value.trim()
    const same = text === shown.value.text || (!shown.value.text && text === props.name.trim())
    if (custom.value && !same) write({ ...shown.value, text })
}

const pickFont = (font: string) => write({ ...shown.value, font, image: '' })
const fontRow = useRovingRadio<string>(
    () => SIGNATURE_FONTS,
    () => shown.value.font,
    pickFont,
)

function useImage(image: string) {
    write({ ...shown.value, font: '', image })
    // Main keeps each new one, which the image's name alone may not show.
    void saved.value?.load()
}

const useSaved = (bytes: Uint8Array) =>
    run(async () => useImage(await window.api.saveSignature(props.path, bytes)))

const chooseImage = () =>
    run(async () => {
        const image = await window.api.pickSignature(props.path)
        if (image) useImage(image)
    })

const saveDrawing = (png: Uint8Array) => window.api.saveSignature(props.path, png)

// Main only sends a preview for a font it has listed, so the list comes first.
watch(
    way,
    async (now) => {
        if (now !== 'typed') return
        try {
            await window.api.styleOptions()
            loadFontPreviews([...SIGNATURE_FONTS], (font) => window.api.fontPreview(font))
        } catch (err) {
            // The names just stay in the UI font.
            console.warn('[signature] font previews failed:', err)
        }
    },
    { immediate: true },
)
</script>
