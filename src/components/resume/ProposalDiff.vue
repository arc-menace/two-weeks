<template>
    <div class="min-h-0">
        <div ref="host" class="h-full w-full"></div>
        <!-- Each hunk's buttons sit in a view zone under it; Teleport keeps them kit buttons with the app's i18n. -->
        <Teleport v-for="zone in zones" :key="zone.id" :to="zone.node">
            <div class="flex h-full items-center gap-2 ps-2 text-xs">
                <AppButton
                    variant="tonal"
                    size="x-small"
                    color="primary"
                    :disabled="busy || isStale(zone.hunk, proposed.stale)"
                    :title="
                        isStale(zone.hunk, proposed.stale)
                            ? $t('resume.proposalDiff.staleTitle')
                            : $t('resume.proposalDiff.acceptTitle')
                    "
                    @click="emit('accept', zone.hunk)"
                >
                    {{ $t('resume.proposalDiff.accept') }}
                </AppButton>
                <AppButton
                    variant="tonal"
                    size="x-small"
                    :disabled="busy"
                    :title="$t('resume.proposalDiff.rejectTitle')"
                    @click="emit('reject', zone.hunk)"
                >
                    {{ $t('resume.proposalDiff.reject') }}
                </AppButton>
                <span v-if="isStale(zone.hunk, proposed.stale)" class="text-warning">
                    {{ $t('resume.proposalDiff.stale') }}
                </span>
            </div>
        </Teleport>
    </div>
</template>

<script setup lang="ts">
// The AI chat's proposed edits to one file against its buffer (sc-291). The chat holds the
// proposal's text, so this only shows it and hands each hunk's Accept or Reject back.
import { nextTick, onBeforeUnmount, onMounted, shallowRef, useTemplateRef, watch } from 'vue'
import { applyEditorTheme, diffEditorOptions, monaco } from '../../composables/monaco'
import { claimMarker, type CheckedClaims } from '../../composables/claimCheck'
import { hunkOfLineChange, isStale, type Hunk } from '../../composables/editProposal'
import type { ProposedFile } from '../../composables/resumeChat'
import { useEffectiveDark } from '../../composables/theme'
import AppButton from '../ui/AppButton.vue'

const props = defineProps<{
    /** The buffer: the original side, edited only by accepting. */
    model: monaco.editor.ITextModel
    proposed: ProposedFile
    sideBySide: boolean
    /** What the last claim check flagged, marked where the proposal still says it (sc-725). */
    claims?: CheckedClaims | null
    /** The AI is still editing the proposal, so hunks wait. */
    busy?: boolean
}>()
const emit = defineEmits<{ accept: [hunk: Hunk]; reject: [hunk: Hunk] }>()

/** A hunk's buttons: a line's height, as the zone under the hunk. */
const ZONE_HEIGHT = 26
/** After the zone the diff gives deleted lines at the same place, which has the default 10000. */
const ZONE_ORDINAL = 10_001

type Zone = { id: string; node: HTMLElement; hunk: Hunk }

const host = useTemplateRef<HTMLDivElement>('host')
const zones = shallowRef<Zone[]>([])
let editor: monaco.editor.IStandaloneDiffEditor | null = null
let scratch: monaco.editor.ITextModel | null = null
let listeners: monaco.IDisposable[] = []
let markClaims: ReturnType<typeof claimMarker> | null = null

onMounted(() => {
    applyEditorTheme()
    scratch = monaco.editor.createModel(props.proposed.text, props.model.getLanguageId())
    editor = monaco.editor.createDiffEditor(host.value!, {
        ...diffEditorOptions(),
        renderSideBySide: props.sideBySide,
        useInlineViewWhenSpaceIsLimited: false,
        hideUnchangedRegions: { enabled: true },
        // The margin arrow is side by side only, and a reviewed hunk needs Accept as well as Reject.
        renderMarginRevertIcon: false,
        // A change in spaces is a change the user should see before it lands.
        ignoreTrimWhitespace: false,
    })
    // Monaco hides warnings in a read-only editor. Only here: the buffer's side would show its others.
    editor.getModifiedEditor().updateOptions({ renderValidationDecorations: 'on' })
    markClaims = claimMarker(scratch)
    if (props.claims) markClaims(props.claims)
    editor.setModel({ original: props.model, modified: scratch })
    editor.onDidUpdateDiff(() => placeZones(editor?.getLineChanges() ?? []))
    // Until the diff catches up with a change, its hunks would name the wrong lines.
    listeners = [props.model, scratch].map((m) => m.onDidChangeContent(() => placeZones([])))
})

/** One zone under each hunk the diff found, holding its buttons. */
function placeZones(changes: monaco.editor.ILineChange[]) {
    editor?.getModifiedEditor().changeViewZones((accessor) => {
        for (const zone of zones.value) accessor.removeZone(zone.id)
        zones.value = changes.map((change) => {
            const node = document.createElement('div')
            // Monaco draws its text layer over the zones, which would take every click.
            node.style.zIndex = '1'
            const id = accessor.addZone({
                // A deletion has no lines of its own, so its zone goes after the line before it.
                afterLineNumber: change.modifiedEndLineNumber || change.modifiedStartLineNumber,
                heightInPx: ZONE_HEIGHT,
                ordinal: ZONE_ORDINAL,
                domNode: node,
            })
            return { id, node, hunk: hunkOfLineChange(change) }
        })
    })
}

watch(
    () => props.proposed.text,
    (text) => {
        if (scratch && scratch.getValue() !== text) scratch.setValue(text)
    },
)

watch(
    () => props.claims,
    (claims) => markClaims?.(claims ?? null),
)

watch(
    () => props.sideBySide,
    (renderSideBySide) => editor?.updateOptions({ renderSideBySide }),
)

// App.vue flips data-theme first; the editor's colors are read from it.
watch(useEffectiveDark(), () => void nextTick(applyEditorTheme), { flush: 'post' })

onBeforeUnmount(() => {
    for (const listener of listeners) listener.dispose()
    zones.value = []
    editor?.dispose()
    editor = null
    scratch?.dispose()
    scratch = null
})
</script>
