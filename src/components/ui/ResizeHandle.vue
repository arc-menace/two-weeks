<template>
    <div
        role="separator"
        :aria-orientation="grows === 'right' ? 'vertical' : 'horizontal'"
        :aria-label="label"
        :aria-valuenow="size"
        :aria-valuemin="min"
        :aria-valuemax="max"
        tabindex="0"
        class="group flex flex-none touch-none outline-none"
        :class="
            grows === 'right'
                ? 'cursor-col-resize justify-center'
                : 'cursor-row-resize items-center'
        "
        @pointerdown="startDrag"
        @dblclick="size = defaultSize"
        @keydown="onKey"
    >
        <div
            class="group-hover:bg-brand-500 group-focus-visible:bg-brand-600 rounded-full transition-colors"
            :class="[
                grows === 'right' ? 'h-full w-0.5' : 'h-0.5 w-full',
                dragging ? 'bg-brand-500' : 'bg-transparent',
            ]"
        ></div>
    </div>
</template>

<script setup lang="ts">
// A drag, arrow-key and double-click handle for a panel's width or height. `grows` is the
// way dragging makes the panel bigger: a left panel grows right, a bottom one grows up.
import { ref } from 'vue'

const props = defineProps<{
    label: string
    grows: 'right' | 'up'
    min: number
    max: number
    /** What a double-click puts back. */
    defaultSize: number
}>()

const size = defineModel<number>({ required: true })

const KEY_STEP = 16
const dragging = ref(false)

const clamp = (value: number) => Math.round(Math.min(props.max, Math.max(props.min, value)))

function startDrag(event: PointerEvent) {
    if (event.button !== 0) return
    const handle = event.currentTarget as HTMLElement
    const start = props.grows === 'right' ? event.clientX : -event.clientY
    const startSize = size.value
    handle.setPointerCapture(event.pointerId)
    dragging.value = true
    const move = (e: PointerEvent) => {
        size.value = clamp(startSize + (props.grows === 'right' ? e.clientX : -e.clientY) - start)
    }
    const end = () => {
        dragging.value = false
        handle.removeEventListener('pointermove', move)
        handle.removeEventListener('pointerup', end)
        handle.removeEventListener('pointercancel', end)
    }
    handle.addEventListener('pointermove', move)
    handle.addEventListener('pointerup', end)
    handle.addEventListener('pointercancel', end)
}

function onKey(event: KeyboardEvent) {
    const [smaller, bigger] =
        props.grows === 'right' ? ['ArrowLeft', 'ArrowRight'] : ['ArrowDown', 'ArrowUp']
    const next = {
        [smaller]: size.value - KEY_STEP,
        [bigger]: size.value + KEY_STEP,
        Home: props.min,
        End: props.max,
    }[event.key]
    if (next === undefined) return
    event.preventDefault()
    size.value = clamp(next)
}
</script>
