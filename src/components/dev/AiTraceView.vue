<template>
    <!-- Off: the chat's live region is for bubbles, not a streamed dump of every prompt. -->
    <div class="flex flex-col gap-2" aria-live="off">
        <p class="text-ink-soft m-0 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <span v-for="kind in KINDS" :key="kind" class="flex items-center gap-1.5">
                <span
                    class="inline-block size-3 rounded-sm"
                    :class="`tw-trace-${kind}`"
                    aria-hidden="true"
                />
                {{ $t(KIND_LABELS[kind]) }}
            </span>
        </p>
        <p v-if="!sessionBlocks.length" class="text-ink-soft m-0 text-sm">
            {{ $t('dev.aiTraceView.empty') }}
        </p>
        <template v-for="session in sessionBlocks" :key="session.id">
            <p class="text-ink-faint m-0 self-center text-xs">
                {{ $t('dev.aiTraceView.sessionStarted', { model: session.model }) }}
            </p>
            <section
                v-for="(block, i) in session.blocks"
                :key="i"
                class="border-line rounded-lg border-[1px] border-solid"
            >
                <h3
                    class="text-ink-faint m-0 px-2.5 pt-1.5 text-[11px] font-semibold tracking-wide uppercase"
                >
                    {{ $t(block.label) }}
                </h3>
                <div class="px-2.5 pt-1 pb-2 font-mono text-xs break-words">
                    <template v-for="(span, j) in block.spans" :key="j">
                        <details v-if="folds(span)" class="tw-trace-system rounded-sm px-1">
                            <summary class="cursor-pointer font-sans">
                                {{
                                    $t(
                                        'dev.aiTraceView.folded',
                                        { count: formatNumber(span.text.length) },
                                        span.text.length,
                                    )
                                }}
                            </summary>
                            <span class="whitespace-pre-wrap">{{ span.text }}</span>
                        </details>
                        <span
                            v-else
                            class="whitespace-pre-wrap"
                            :class="`tw-trace-${span.kind}`"
                            :title="$t(KIND_LABELS[span.kind])"
                            >{{ span.text }}</span
                        >
                    </template>
                </div>
            </section>
        </template>
    </div>
</template>

<script setup lang="ts">
// The "Full AI messages" view (developer features): each traced session of a chat as the
// model saw it, in place of the chat's bubbles. See docs/ai.md, "The dev trace".
import { computed } from 'vue'
import type { AiTraceSession } from '../../composables/aiTrace'
import { formatNumber, type MessageKey } from '../../i18n'
import type { AiTraceKind, AiTraceSpan } from '../../shared/aiTrace'

const props = defineProps<{ sessions: AiTraceSession[] }>()

const KINDS: AiTraceKind[] = ['system', 'hidden', 'shown']
// Also each part's title, for anyone who can't tell the tints apart.
const KIND_LABELS: Record<AiTraceKind, MessageKey> = {
    system: 'dev.aiTraceView.kinds.system',
    hidden: 'dev.aiTraceView.kinds.hidden',
    shown: 'dev.aiTraceView.kinds.shown',
}

/** The app's own text past this length starts folded: a journal or a document buries the rest. */
const FOLD_AT = 800

const folds = (span: AiTraceSpan) => span.kind === 'system' && span.text.length > FOLD_AT

const sessionBlocks = computed(() =>
    props.sessions.map((session) => ({
        id: session.id,
        model: session.model,
        blocks: [
            {
                label: 'dev.aiTraceView.blocks.systemPrompt',
                spans: [{ kind: 'system', text: session.systemPrompt }] as AiTraceSpan[],
            },
            ...session.entries.map((entry) => ({
                label:
                    entry.type === 'input'
                        ? 'dev.aiTraceView.blocks.toModel'
                        : 'dev.aiTraceView.blocks.fromModel',
                spans: entry.spans,
            })),
        ],
    })),
)
</script>

<style scoped>
.tw-trace-system {
    background: color-mix(in srgb, var(--color-warning) 18%, transparent);
}

.tw-trace-hidden {
    background: color-mix(in srgb, var(--color-violet) 24%, transparent);
}

.tw-trace-shown {
    background: color-mix(in srgb, var(--color-brand-500) 20%, transparent);
}
</style>
