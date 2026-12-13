<template>
    <ul class="m-0 flex list-none flex-col gap-1.5 p-0">
        <li v-for="(c, i) in changes" :key="i">
            <label class="flex items-start gap-2 text-sm">
                <input v-model="c.checked" type="checkbox" class="accent-brand-500 mt-1" />
                <span class="flex min-w-0 flex-1 flex-col gap-1">
                    <span v-if="c.diff" class="text-ink-soft">
                        {{
                            c.current
                                ? c.label
                                : $t('journal.resumeChangeList.newField', { label: c.label })
                        }}
                        <span v-if="c.removes" class="text-warning">
                            · {{ $t('journal.resumeChangeList.removesText') }}
                        </span>
                    </span>
                    <span v-else class="break-words">
                        <span class="text-ink-soft">{{
                            $t('journal.resumeChangeList.fieldLabel', { label: c.label })
                        }}</span>
                        <template v-if="c.current">
                            <span class="text-ink-faint line-through">{{ c.current }}</span>
                            &rarr;
                        </template>
                        {{ c.value }}
                    </span>
                    <TextDiff
                        v-if="c.diff"
                        :before="c.current"
                        :after="c.value"
                        class="border-line rounded-md border-[1px] border-solid px-3 py-2"
                    />
                </span>
            </label>
        </li>
    </ul>
</template>

<script setup lang="ts">
// The field changes the resume import proposes for one saved item (sc-327). The
// rows are the review's own, so a checkbox writes through to what Save writes.
import TextDiff from '../ui/TextDiff.vue'
import type { ChangeRow } from '../../composables/resumeImport'

const changes = defineModel<ChangeRow[]>('changes', { required: true })
</script>
