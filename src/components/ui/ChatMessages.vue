<template>
    <template v-for="message in messages" :key="message.id">
        <div
            v-if="message.role === 'user'"
            class="bg-ai-50 text-ink max-w-[85%] self-end rounded-xl text-sm whitespace-pre-wrap"
            :class="pad"
        >
            {{ message.text }}
        </div>
        <p v-else-if="message.role === 'note'" class="text-ink-faint m-0 self-center text-xs">
            {{ message.text }}
        </p>
        <div v-else class="flex max-w-[85%] flex-col gap-1 self-start">
            <MarkdownView
                v-if="message.text.trim()"
                :source="message.text"
                class="border-line rounded-xl border-[1px] border-solid"
                :class="pad"
            />
            <!-- What a chat shows under a reply: its time, tokens, edits. -->
            <slot name="reply" :message="message" />
        </div>
    </template>
    <!-- The streaming bubbles aren't live, so a screen reader doesn't read a reply token by
         token; the finished reply is read here once. -->
    <p class="sr-only" aria-live="polite">{{ announcement }}</p>
</template>

<script
    setup
    lang="ts"
    generic="M extends { id: number; role: 'user' | 'assistant' | 'note'; text: string }"
>
// A chat's messages as bubbles: the user's on the right, the AI's markdown on the left,
// the app's own notes centred. Goes inside the chat's scrolling column.
import { computed, nextTick, ref, watch } from 'vue'
import MarkdownView from './MarkdownView.vue'

const props = defineProps<{
    messages: readonly M[]
    /** The tighter bubbles of a chat panel, rather than a dialog's. */
    compact?: boolean
    /** True while a reply streams in; when it turns false the reply is announced. */
    replying?: boolean
    /** True when the reply ended in an error, which the chat's alert reads instead of the reply. */
    failed?: boolean
}>()

defineSlots<{ reply?: (props: { message: M }) => unknown }>()

const pad = computed(() => (props.compact ? 'px-3 py-1.5' : 'px-3.5 py-2'))

const announcement = ref('')
watch(
    () => props.replying,
    async (now, before) => {
        if (now || !before) return
        const last = props.messages.at(-1)
        const text = !props.failed && last?.role === 'assistant' ? last.text : ''
        // Cleared first, so a reply worded like the last one is read again rather than ignored as unchanged.
        announcement.value = ''
        await nextTick()
        announcement.value = text
    },
)
// Emptied with the chat, so a cleared conversation leaves no copy of its last reply behind.
watch(
    () => props.messages.length,
    (count, before) => {
        if (count < before) announcement.value = ''
    },
)
</script>
