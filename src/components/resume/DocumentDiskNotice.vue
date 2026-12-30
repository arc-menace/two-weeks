<template>
    <div
        v-if="doc.conflict !== null || doc.missing"
        role="status"
        class="bg-warning/15 text-ink border-line border-s-warning flex flex-none flex-wrap items-center gap-x-3 gap-y-1 border-t-0 border-e-0 border-b-[1px] border-s-4 border-solid px-3 py-1.5 text-sm"
    >
        <!-- One item, so the icon stays beside the text when the buttons wrap below. -->
        <span
            class="flex min-w-0 items-center gap-x-3"
            :class="message ? 'flex-auto' : 'flex-none'"
        >
            <IconWarning class="text-warning h-4 w-4 flex-none" aria-hidden="true" />
            <span v-if="message" class="min-w-0 wrap-anywhere">{{ message }}</span>
        </span>
        <form
            v-if="doc.conflict === null && naming"
            class="flex min-w-0 flex-1 items-center gap-2"
            @submit.prevent="submit"
        >
            <label :for="inputId" class="flex-none">{{
                $t('resume.documentDiskNotice.saveAsLabel')
            }}</label>
            <input
                :id="inputId"
                ref="input"
                v-model="name"
                class="border-line bg-card text-ink min-w-0 flex-1 rounded border-[1px] border-solid px-2 py-0.5 text-sm"
                @keydown.escape.prevent="naming = false"
            />
            <AppButton variant="tonal" size="small" type="button" @click="naming = false">
                {{ $t('common.cancel') }}
            </AppButton>
            <AppButton variant="tonal" size="small" type="submit" :disabled="!name.trim()">
                {{ $t('common.save') }}
            </AppButton>
        </form>
        <!-- One item, so the buttons wrap below the message together. -->
        <div v-else class="flex flex-wrap items-center gap-x-3 gap-y-1">
            <template v-if="doc.conflict !== null && replacedBy">
                <AppButton variant="tonal" size="small" @click="emit('takeTheirs')">{{
                    $t('resume.documentDiskNotice.takeTheirs')
                }}</AppButton>
            </template>
            <template v-else-if="doc.conflict !== null">
                <AppButton
                    variant="tonal"
                    size="small"
                    @click="emit('update:comparing', !comparing)"
                >
                    {{
                        comparing
                            ? $t('resume.documentDiskNotice.hideChanges')
                            : $t('resume.documentDiskNotice.compare')
                    }}
                </AppButton>
                <AppButton variant="tonal" size="small" @click="emit('takeTheirs')">{{
                    $t('resume.documentDiskNotice.takeTheirs')
                }}</AppButton>
                <AppButton variant="tonal" size="small" @click="emit('keepMine')">{{
                    $t('resume.documentDiskNotice.keepMine')
                }}</AppButton>
            </template>
            <template v-else>
                <AppButton variant="tonal" size="small" @click="startNaming">{{
                    $t('resume.documentDiskNotice.saveAs')
                }}</AppButton>
                <AppButton variant="tonal" size="small" @click="emit('save')">{{
                    $t('common.save')
                }}</AppButton>
            </template>
        </div>
    </div>
</template>

<script setup lang="ts">
// What another program did to an open document: changed it under unsaved
// edits, or deleted or moved it away (sc-146). A Style tab's file (sc-318) only
// ever has the first, or its file swapped for the other kind (sc-388).
// Warning-tinted, since the brand tint was too faint to notice; its buttons
// skip the primary color, which clashes with the tint.
import { computed, nextTick, ref, useId, useTemplateRef, watch } from 'vue'
import type { OpenDocument } from '../../composables/openDocuments'
import { t } from '../../i18n'
import IconWarning from '../../assets/icons/triangle-exclamation.svg?component'
import AppButton from '../ui/AppButton.vue'

const props = defineProps<{
    doc: Pick<OpenDocument, 'path' | 'conflict'> & { missing?: boolean }
    comparing: boolean
    /** Another kind of file that took this one's place under the edits (sc-388): only taking it is offered. */
    replacedBy?: string | null
}>()
const emit = defineEmits<{
    'update:comparing': [comparing: boolean]
    keepMine: []
    takeTheirs: []
    save: []
    /** A new document folder's path in the resume folder. */
    saveAs: [path: string]
}>()

const inputId = `save-as-${useId()}`
const input = useTemplateRef<HTMLInputElement>('input')
const naming = ref(false)
const name = ref('')

/** Null while the "save as" form takes its place. */
const message = computed(() => {
    if (props.doc.conflict !== null) {
        return props.replacedBy
            ? t('resume.documentDiskNotice.replaced', { file: props.replacedBy })
            : t('resume.documentDiskNotice.changed')
    }
    return naming.value ? null : t('resume.documentDiskNotice.deleted')
})

async function startNaming() {
    name.value = props.doc.path
    naming.value = true
    await nextTick()
    input.value?.select()
}

function submit() {
    if (name.value.trim()) emit('saveAs', name.value.trim())
}

watch(
    () => props.doc.missing,
    (missing) => {
        if (!missing) naming.value = false
    },
)
</script>
