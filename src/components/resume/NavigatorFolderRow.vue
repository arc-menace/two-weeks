<template>
    <div
        class="group flex items-center gap-1 rounded-md"
        :class="dropping ? 'bg-brand-50' : 'hover:bg-paper'"
        :style="{ paddingInlineStart: indent(depth) }"
        :draggable="!renaming && !disabled"
        @contextmenu="emit('menu', $event)"
        @dragstart="emit('dragstart', $event)"
        @dragend="emit('dragend', $event)"
        @dragover="emit('dragover', $event)"
        @dragleave="emit('dragleave', $event)"
        @drop="emit('drop', $event)"
    >
        <InlineRenameField
            v-if="renaming"
            :value="name"
            :label="$t('resume.navigatorFolderRow.rename', { name })"
            @rename="emit('rename', $event)"
            @cancel="emit('cancelRename')"
        />
        <button
            v-else
            type="button"
            class="text-ink-soft flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 border-none bg-transparent px-1 py-1.5 text-start text-sm"
            :aria-expanded="!collapsed"
            @click="collapsed = !collapsed"
        >
            <IconChevronRight
                class="text-ink-faint h-2.5 w-2.5 flex-none transition-transform"
                :class="{ 'rotate-90': !collapsed }"
                aria-hidden="true"
            />
            <component
                :is="collapsed ? IconFolder : IconFolderOpen"
                class="h-3.5 w-3.5 flex-none"
                :style="{ color: folderShade(color) }"
                aria-hidden="true"
            />
            <span class="min-w-0 flex-1 truncate">{{ name }}</span>
            <span class="text-ink-faint flex-none text-xs">{{ count }}</span>
        </button>
        <template v-if="!renaming">
            <button
                v-if="canAdd"
                type="button"
                class="text-ink-faint hover:text-ink flex h-6 w-6 flex-none cursor-pointer items-center justify-center rounded-full border-none bg-transparent opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100"
                :aria-label="$t('resume.navigatorFolderRow.addTo', { name })"
                :title="$t('common.add')"
                :disabled="disabled"
                @click="emit('add', $event)"
            >
                <IconPlus class="h-3 w-3" aria-hidden="true" />
            </button>
            <button
                type="button"
                class="text-ink-faint hover:text-ink flex h-6 w-6 flex-none cursor-pointer items-center justify-center rounded-full border-none bg-transparent opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100"
                :aria-label="$t('resume.navigatorFolderRow.actionsFor', { name })"
                :title="$t('resume.navigatorFolderRow.actions')"
                :disabled="disabled"
                @click="emit('menu', $event)"
            >
                <IconEllipsisVertical class="h-3 w-3" aria-hidden="true" />
            </button>
        </template>
    </div>
</template>

<script setup lang="ts">
// A subfolder in the Documents panel (sc-375): opens and closes its rows, drags
// and takes drops, and turns into a field while being renamed.
import { folderShade } from '../../composables/statusColor'
import { indent } from '../../composables/documentNavigator'
import IconChevronRight from '../../assets/icons/chevron-right.svg?component'
import IconEllipsisVertical from '../../assets/icons/ellipsis-vertical.svg?component'
import IconFolder from '../../assets/icons/folder.svg?component'
import IconFolderOpen from '../../assets/icons/folder-open.svg?component'
import IconPlus from '../../assets/icons/plus.svg?component'
import InlineRenameField from '../ui/InlineRenameField.vue'

defineProps<{
    name: string
    color: string | null
    count: number
    depth: number
    /** False at the deepest level, where it can't hold another folder. */
    canAdd: boolean
    renaming?: boolean
    disabled?: boolean
    dropping?: boolean
}>()
const collapsed = defineModel<boolean>('collapsed', { required: true })
const emit = defineEmits<{
    add: [event: MouseEvent]
    menu: [event: MouseEvent]
    rename: [name: string]
    cancelRename: []
    dragstart: [event: DragEvent]
    dragend: [event: DragEvent]
    dragover: [event: DragEvent]
    dragleave: [event: DragEvent]
    drop: [event: DragEvent]
}>()
</script>
