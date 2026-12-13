<template>
    <!-- Native <dialog> for the same reasons as ConfirmDialog. -->
    <dialog
        ref="dialog"
        class="bg-raised text-ink m-auto w-[min(28rem,90vw)] border-0 p-0 backdrop:bg-black/40"
        style="border-radius: var(--radius-card); box-shadow: var(--shadow-card)"
        aria-labelledby="export-fonts-title"
        @close="settle(null)"
    >
        <form class="flex flex-col gap-4 p-5" @submit.prevent="choose(true)">
            <h2 id="export-fonts-title" class="m-0 text-lg font-semibold">
                {{ $t('resume.exportFontsDialog.title') }}
            </h2>
            <p class="text-ink-soft m-0 text-sm">
                {{
                    $t(
                        'resume.exportFontsDialog.body',
                        { fonts: formatList(fonts, 'unit') },
                        fonts.length,
                    )
                }}
            </p>
            <label class="text-ink flex items-center gap-2 text-sm">
                <input v-model="include" type="checkbox" class="accent-brand-500" />
                {{ $t('resume.exportFontsDialog.include') }}
            </label>
            <p v-if="include" role="alert" class="text-danger m-0 text-sm">
                {{ $t('resume.exportFontsDialog.includeWarning') }}
            </p>
            <div class="flex justify-end gap-2">
                <AppButton variant="text" size="small" @click="choose(false)">{{
                    $t('common.cancel')
                }}</AppButton>
                <AppButton color="primary" variant="flat" size="small" type="submit">{{
                    $t('resume.exportFontsDialog.export')
                }}</AppButton>
            </div>
        </form>
    </dialog>
</template>

<script setup lang="ts">
// Asked before a template export that would pack licensed fonts (sc-417). Resolves
// to whether to include them, or null on Cancel, Escape or a second ask.
import { ref, useTemplateRef } from 'vue'
import { formatList } from '../../i18n'
import AppButton from '../ui/AppButton.vue'

const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const fonts = ref<string[]>([])
const include = ref(false)

let resolve: ((answer: { include: boolean } | null) => void) | null = null

function settle(answer: { include: boolean } | null) {
    resolve?.(answer)
    resolve = null
}

function choose(go: boolean) {
    settle(go ? { include: include.value } : null)
    dialog.value?.close() // its @close then finds nothing left to settle
}

/** `remembered` is the checkbox as the user last left it. */
function ask(names: string[], remembered: boolean): Promise<{ include: boolean } | null> {
    settle(null)
    fonts.value = names
    include.value = remembered
    // Unmounted: nothing would ever answer, so cancel rather than leave the export busy.
    if (!dialog.value) return Promise.resolve(null)
    dialog.value.showModal()
    return new Promise((r) => (resolve = r))
}

defineExpose({ ask })
</script>
