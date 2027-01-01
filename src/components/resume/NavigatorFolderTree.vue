<template>
    <div v-for="node in level.folders" :key="node.folder.id" class="flex flex-none flex-col">
        <NavigatorFolderRow
            :data-focus-row="node.folder.id"
            :name="node.folder.name"
            :color="node.folder.color"
            :count="node.count"
            :depth="depth"
            :can-add="node.depth < MAX_FOLDER_DEPTH"
            :collapsed="tree.isCollapsed(node.folder.id)"
            :renaming="tree.renamingId === node.folder.id"
            :disabled="tree.disabled"
            :dropping="tree.dropTargetId === node.folder.id"
            @update:collapsed="tree.setCollapsed(node.folder.id, $event)"
            @add="tree.add(node.folder, $event)"
            @menu="tree.menu(node.folder, $event)"
            @rename="(name) => tree.rename(node.folder, name)"
            @cancel-rename="tree.cancelRename()"
            @dragstart="tree.dragStart({ type: 'folder', id: node.folder.id }, $event)"
            @dragend="tree.dragEnd()"
            @dragover="tree.dragOver(node.folder.id, $event)"
            @dragleave="tree.dragLeave(node.folder.id, $event)"
            @drop="tree.drop(node.folder.id, $event)"
        />
        <NavigatorReveal :open="!tree.isCollapsed(node.folder.id)" :animate="tree.animate">
            <NavigatorFolderTree :level="node" :depth="depth + 1" :tree="tree">
                <template #item="slot">
                    <slot name="item" v-bind="slot" />
                </template>
            </NavigatorFolderTree>
        </NavigatorReveal>
    </div>
    <template v-for="item in level.items" :key="tree.keyOf(item)">
        <slot name="item" :item="item" :depth="depth" />
    </template>
</template>

<script setup lang="ts" generic="T">
// One level of a section's folders, then its items, recursing into each open
// subfolder (sc-375). The navigator renders the items and owns every action.
import type { NavigatorTreeLevel } from '../../composables/documentNavigator'
import { MAX_FOLDER_DEPTH } from '../../shared/navigatorFolders'
import NavigatorFolderRow from './NavigatorFolderRow.vue'
import NavigatorReveal from './NavigatorReveal.vue'
import type { FolderTreeController } from './folderTreeController'

defineProps<{
    level: NavigatorTreeLevel<T>
    /** Levels under the top folder, for indenting. */
    depth: number
    tree: FolderTreeController<T>
}>()

defineSlots<{ item(props: { item: T; depth: number }): unknown }>()
</script>
