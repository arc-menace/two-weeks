<template>
    <div
        class="group flex items-center gap-1 rounded-md border-0 border-s-[3px] border-solid"
        :class="
            active
                ? 'bg-brand-50 border-brand-500 text-ink font-medium'
                : 'text-ink-soft hover:bg-paper border-transparent'
        "
        :style="depth ? { paddingInlineStart: indent(depth) } : undefined"
        :draggable="draggable && !renaming && !disabled"
        @contextmenu="emit('menu', $event)"
        @dragstart="emit('dragstart', $event)"
        @dragend="emit('dragend', $event)"
    >
        <InlineRenameField
            v-if="renaming"
            :value="stem(name)"
            :label="$t('resume.documentRow.rename', { name })"
            @rename="emit('rename', $event)"
            @cancel="emit('cancelRename')"
        />
        <button
            v-else
            type="button"
            class="flex min-w-0 flex-1 cursor-pointer items-center gap-2 border-none bg-transparent px-2 py-1.5 text-start text-sm text-inherit disabled:cursor-default"
            :class="{ 'italic opacity-70': missing }"
            :title="title"
            :aria-current="active || undefined"
            :disabled="missing || disabled"
            :style="previewPath ? { anchorName } : undefined"
            @click="emit('open')"
            @mouseenter="startPreview"
            @mouseleave="stopPreview"
        >
            <IconFileLines
                class="text-ink-faint mt-1 h-3 w-3 flex-none self-start"
                role="img"
                :aria-label="kindLabel"
            />
            <span class="flex min-w-0 flex-1 flex-col">
                <span class="truncate">
                    <span v-if="label" class="text-ink-faint me-1 text-xs">{{ label }}</span>
                    {{ displayName ?? name }}
                </span>
                <span v-for="note in notes" :key="note" class="text-ink-faint text-xs text-pretty">
                    {{ note }}
                </span>
            </span>
            <span
                v-if="dirty"
                class="bg-ink-soft mt-1.5 h-2 w-2 flex-none self-start rounded-full"
                role="img"
                :aria-label="$t('resume.documentRow.unsavedChanges')"
            ></span>
        </button>
        <!-- Mounted on hover only, so a hidden row never renders its template. A manual
             popover, so it leaves an open menu alone. -->
        <div
            v-if="previewShown && previewPath"
            ref="preview"
            popover="manual"
            class="tw-row-preview bg-raised border-line shadow-card w-[14rem] overflow-hidden rounded-md border-[1px] border-solid p-0"
            :style="{ positionAnchor: anchorName }"
        >
            <TemplateThumbnail :path="previewPath" :name="displayName ?? name">
                <template #default="{ loading }">
                    <p class="text-ink-soft m-0 px-3 py-2 text-sm">
                        {{ loading ? $t('resume.documentRow.rendering') : (displayName ?? name) }}
                    </p>
                </template>
            </TemplateThumbnail>
        </div>
        <slot v-if="!renaming" name="trailing" />
        <button
            v-if="!renaming"
            type="button"
            class="text-ink-faint hover:text-ink flex h-6 w-6 flex-none cursor-pointer items-center justify-center rounded-full border-none bg-transparent opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100"
            :aria-label="$t('resume.documentRow.actionsFor', { name })"
            :title="$t('resume.documentRow.actions')"
            :disabled="disabled"
            @click="emit('menu', $event)"
        >
            <IconEllipsisVertical class="h-3 w-3" aria-hidden="true" />
        </button>
    </div>
</template>

<script setup lang="ts">
// One document in the navigator: opens on click, a menu on right-click or its
// button, and an inline field while being renamed.
import { computed, nextTick, onBeforeUnmount, ref, useId, useTemplateRef } from 'vue'
import { t } from '../../i18n'
import type { DocumentKind } from '../../shared/documents'
import { indent } from '../../composables/documentNavigator'
import IconEllipsisVertical from '../../assets/icons/ellipsis-vertical.svg?component'
import IconFileLines from '../../assets/icons/file-lines.svg?component'
import InlineRenameField from '../ui/InlineRenameField.vue'
import TemplateThumbnail from './TemplateThumbnail.vue'

const props = defineProps<{
    /** The file name, which Rename edits. */
    name: string
    /** Shown in place of the file name, e.g. a template's `template-name`. */
    displayName?: string
    kind: DocumentKind | null
    /** Shown before the name, e.g. "Default". */
    label?: string
    /** Each on its own line under the name, e.g. "Sent Nov 2, 2026", since beside it they cut it off. */
    notes?: string[]
    title?: string
    active?: boolean
    dirty?: boolean
    missing?: boolean
    disabled?: boolean
    renaming?: boolean
    /** A template's path, to show its first page on hover (sc-303). */
    previewPath?: string
    /** Levels under its top folder, for indenting in the tree (sc-375). */
    depth?: number
    /** Can be dragged into a folder. */
    draggable?: boolean
}>()

const emit = defineEmits<{
    open: []
    menu: [event: MouseEvent]
    rename: [name: string]
    cancelRename: []
    dragstart: [event: DragEvent]
    dragend: [event: DragEvent]
}>()

const kindLabel = computed(() =>
    t(
        props.kind === 'cover-letter'
            ? 'resume.documentRow.kinds.coverLetter'
            : props.kind === 'resume'
              ? 'resume.documentRow.kinds.resume'
              : 'resume.documentRow.kinds.pdf',
    ),
)

// A template's first page, beside the row once the pointer has rested on it.
const anchorName = `--row-${useId().replace(/[^\w-]/g, '')}`
const preview = useTemplateRef<HTMLElement>('preview')
const previewShown = ref(false)
let previewTimer: ReturnType<typeof setTimeout> | undefined

function startPreview() {
    if (!props.previewPath) return
    previewTimer = setTimeout(() => {
        previewShown.value = true
        // jsdom has no popover API.
        void nextTick(() => preview.value?.showPopover?.())
    }, 400)
}

function stopPreview() {
    clearTimeout(previewTimer)
    previewShown.value = false
}
onBeforeUnmount(stopPreview)

// A rename edits the name without its extension.
const stem = (name: string) => name.replace(/\.(md|markdown)$/i, '')
</script>

<style scoped>
/* Beside the row, flipping to the other side or upward when there is no room. */
.tw-row-preview {
    inset: auto;
    margin: 0 8px;
    top: anchor(top);
    left: anchor(right);
    position-try-fallbacks:
        flip-block,
        flip-inline,
        flip-block flip-inline;
}
</style>
