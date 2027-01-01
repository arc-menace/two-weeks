<template>
    <!-- Native <dialog> for the same reasons as NewCompanyModal. -->
    <dialog
        ref="dialog"
        class="bg-raised text-ink m-auto w-[min(40rem,90vw)] border-0 p-0 backdrop:bg-black/40"
        style="border-radius: var(--radius-card); box-shadow: var(--shadow-card)"
        :aria-labelledby="titleId"
        @close="onClose"
    >
        <form class="flex flex-col gap-4 p-5" @submit.prevent="use">
            <h2 :id="titleId" class="text-lg font-semibold">
                {{ $t('resume.signaturePad.title') }}
            </h2>
            <!-- White in both themes, as the page it is printed on. -->
            <canvas
                ref="canvas"
                class="border-line-strong block h-auto w-full cursor-crosshair touch-none rounded-lg border-[1px] border-solid bg-white"
                role="img"
                :aria-label="$t('resume.signaturePad.pad')"
                :width="PAD.width * PIXELS"
                :height="PAD.height * PIXELS"
                @pointerdown="begin"
                @pointermove="extend"
                @pointerup="end"
                @pointercancel="end"
            />
            <p class="text-ink-soft m-0 text-sm">{{ $t('resume.signaturePad.hint') }}</p>
            <p v-if="error" class="text-danger m-0 text-sm" role="alert">{{ error }}</p>
            <div class="flex justify-end gap-2">
                <AppButton
                    variant="text"
                    size="small"
                    class="me-auto"
                    :disabled="!strokes.length || busy"
                    @click="clear"
                >
                    {{ $t('resume.signaturePad.clear') }}
                </AppButton>
                <AppButton variant="text" size="small" @click="dialog?.close()">
                    {{ $t('common.cancel') }}
                </AppButton>
                <AppButton
                    color="primary"
                    size="small"
                    type="submit"
                    :loading="busy"
                    :disabled="!strokes.length"
                >
                    {{ $t('resume.signaturePad.use') }}
                </AppButton>
            </div>
        </form>
    </dialog>
</template>

<script setup lang="ts">
// Signing a cover letter by hand (sc-792). Pointer events cover a mouse, trackpad,
// finger and pen alike. `save` keeps the drawing's PNG and gives its file name, for
// `saved`; the dialog stays open if it fails.
import { shallowRef, useId, useTemplateRef } from 'vue'
import { afterFade } from '../../composables/afterFade'
import { useBusy } from '../../composables/busy'
import {
    drawStrokes,
    inkPressure,
    PAD,
    signaturePng,
    type InkStroke,
} from '../../composables/signaturePad'
import { t } from '../../i18n'
import AppButton from '../ui/AppButton.vue'

const props = defineProps<{ save: (png: Uint8Array) => Promise<string> }>()
const emit = defineEmits<{ saved: [image: string] }>()

/** Canvas pixels per pad unit, so lines stay sharp on a dense screen. */
const PIXELS = 2

const titleId = useId()
const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const { busy, error, run } = useBusy()

const strokes = shallowRef<InkStroke[]>([])
/** The pointer drawing now, so a palm or second finger doesn't join its line. */
let drawing: number | null = null
/** Counts closes, so a save that ends after Cancel signs nothing. */
let closes = 0

function redraw() {
    const context = canvas.value?.getContext('2d')
    if (!context) return
    context.setTransform(PIXELS, 0, 0, PIXELS, 0, 0)
    context.clearRect(0, 0, PAD.width, PAD.height)
    drawStrokes(context, strokes.value)
}

function pointsOf(event: PointerEvent) {
    const box = canvas.value!.getBoundingClientRect()
    // The moves the browser folded into this one, or a fast stroke loses its curves.
    const moves = event.getCoalescedEvents?.() ?? []
    return (moves.length ? moves : [event]).map((move) => ({
        x: ((move.clientX - box.left) / box.width) * PAD.width,
        y: ((move.clientY - box.top) / box.height) * PAD.height,
        pressure: inkPressure(move),
    }))
}

function begin(event: PointerEvent) {
    if (drawing !== null || event.button !== 0 || busy.value) return
    drawing = event.pointerId
    canvas.value?.setPointerCapture?.(event.pointerId)
    strokes.value = [...strokes.value, pointsOf(event)]
    redraw()
}

function extend(event: PointerEvent) {
    if (event.pointerId !== drawing) return
    strokes.value.at(-1)?.push(...pointsOf(event))
    redraw()
}

function end(event: PointerEvent) {
    if (event.pointerId === drawing) drawing = null
}

function clear() {
    strokes.value = []
    drawing = null
    redraw()
}

function reset() {
    clear()
    error.value = null
}

function onClose() {
    closes++
    afterFade(dialog.value, reset)
}

function open() {
    reset()
    dialog.value?.showModal()
}

async function use() {
    const opened = closes
    let image = ''
    const saved = await run(async () => {
        const png = await signaturePng(strokes.value)
        if (!png) throw new Error(t('resume.signaturePad.failed'))
        image = await props.save(png)
    })
    if (closes !== opened) error.value = null
    else if (saved) {
        emit('saved', image)
        dialog.value?.close()
    }
}

defineExpose({ open })
</script>
