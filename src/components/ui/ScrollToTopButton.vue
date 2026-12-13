<template>
    <Transition
        enter-from-class="opacity-0 -translate-y-2"
        leave-to-class="opacity-0 -translate-y-2"
        enter-active-class="transition duration-200"
        leave-active-class="transition duration-200"
    >
        <button
            v-show="visible"
            type="button"
            class="bg-brand-500 hover:bg-brand-600 text-card shadow-card flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-0 p-0"
            :aria-label="$t('ui.scrollToTopButton.label')"
            @click="target?.scrollTo({ top: 0, behavior: smoothScrollBehavior() })"
        >
            <IconChevronDown class="h-3 w-3 rotate-180" aria-hidden="true" />
        </button>
    </Transition>
</template>

<script setup lang="ts">
// Floats over a scroll box and appears once the user has scrolled past a screen's worth.
import { onBeforeUnmount, ref, watch } from 'vue'
import IconChevronDown from '../../assets/icons/chevron-down.svg?component'
import { smoothScrollBehavior } from '../../composables/reducedMotion'

const props = defineProps<{ target: HTMLElement | null }>()

const visible = ref(false)

function update() {
    const el = props.target
    visible.value = !!el && el.scrollTop > el.clientHeight / 2
}

watch(
    () => props.target,
    (el, old) => {
        old?.removeEventListener('scroll', update)
        el?.addEventListener('scroll', update, { passive: true })
        update()
    },
    { immediate: true },
)

onBeforeUnmount(() => props.target?.removeEventListener('scroll', update))
</script>
