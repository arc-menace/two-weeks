<template>
    <div class="flex flex-col">
        <div class="flex items-center gap-3">
            <label :for="id" class="text-ink text-sm font-medium">{{
                label ?? $t('application.questionAnswerField.answer')
            }}</label>
            <span
                :id="`${id}-count`"
                class="ms-auto text-xs tabular-nums"
                :class="over ? 'text-danger font-medium' : 'text-ink-faint'"
            >
                {{ countText }}
            </span>
        </div>
        <!-- The mirror behind the textarea draws the highlight; the textarea draws the text.
             Past the cap the textarea scrolls and the mirror follows it. -->
        <div class="bg-card relative mt-1.5 rounded-lg">
            <div
                ref="mirror"
                aria-hidden="true"
                class="tw-answer-box tw-answer-mirror pointer-events-none absolute inset-0 overflow-hidden text-transparent"
            >
                {{ within }}<mark class="bg-danger/30 rounded-sm text-transparent">{{ extra }}</mark
                >{{ ZERO_WIDTH_SPACE }}
            </div>
            <textarea
                :id="id"
                v-model="model"
                class="tw-field tw-answer-box text-ink placeholder:text-ink-faint relative block max-h-[60vh] w-full resize-none overflow-y-auto bg-transparent transition-colors"
                :class="over ? 'tw-field--error' : ''"
                style="field-sizing: content"
                :style="{ minHeight: `${rows * 1.25 + 1}rem` }"
                :placeholder="placeholder"
                :maxlength="blocking ? limit! : undefined"
                :readonly="readonly"
                :aria-describedby="`${id}-count`"
                :aria-invalid="over || undefined"
                @scroll="syncScroll"
            ></textarea>
        </div>
    </div>
</template>

<script setup lang="ts">
// An application question's answer with its character counter (sc-429). With a
// limit, typing either stops at it (`block`) or carries on with the extra
// highlighted in red and the counter red too.
import { computed, useTemplateRef } from 'vue'
import { characterCount, charactersOver, countAgainstLimit } from '../../shared/applicationQuestion'
import { formatNumber, t } from '../../i18n'

const props = withDefaults(
    defineProps<{
        id: string
        /** Unset shows "Answer". */
        label?: string
        /** Null when the limit is off. */
        limit: number | null
        block?: boolean
        placeholder?: string
        rows?: number
        readonly?: boolean
    }>(),
    { label: undefined, block: false, placeholder: undefined, rows: 4, readonly: false },
)

const model = defineModel<string>({ required: true })

// Gives a trailing newline in the mirror its line height; a constant since it isn't text to translate
const ZERO_WIDTH_SPACE = '\u200b'

const count = computed(() => characterCount(model.value))
const over = computed(() => charactersOver(model.value, props.limit) > 0)
const blocking = computed(() => props.block && props.limit !== null)

const countText = computed(() =>
    props.limit === null
        ? t(
              'application.questionAnswerField.characters',
              { count: formatNumber(count.value) },
              count.value,
          )
        : countAgainstLimit(model.value, props.limit),
)

// Split by the same count the limit uses, so the highlight starts at the first extra character.
const within = computed(() =>
    props.limit === null ? model.value : model.value.slice(0, props.limit),
)
const mirror = useTemplateRef<HTMLElement>('mirror')

function syncScroll(event: Event) {
    if (mirror.value) mirror.value.scrollTop = (event.target as HTMLElement).scrollTop
}

const extra = computed(() => (props.limit === null ? '' : model.value.slice(props.limit)))
</script>

<style scoped>
/* Identical box metrics on both layers, or the highlight drifts off the text it marks. */
.tw-answer-box {
    margin: 0;
    padding: 0.5rem 0.75rem;
    border-width: 1px;
    border-style: solid;
    border-radius: 0.5rem;
    font: inherit;
    font-size: 0.875rem;
    line-height: 1.25rem;
    white-space: pre-wrap;
    overflow-wrap: break-word;
    word-break: normal;
    letter-spacing: normal;
    /* Same gutter on both, so a scrollbar on the textarea doesn't rewrap its text alone. */
    scrollbar-gutter: stable;
}
.tw-answer-mirror {
    border-color: transparent;
}
</style>
