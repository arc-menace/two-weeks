<template>
    <div class="flex flex-col">
        <span :id="`${id}-label`" class="text-ink text-sm font-medium">{{ label }}</span>
        <div
            :id="id"
            role="radiogroup"
            :aria-labelledby="`${id}-label`"
            class="mt-1.5 grid max-h-[22rem] grid-cols-3 gap-2 overflow-y-auto p-0.5"
        >
            <button
                v-for="(template, i) in templates"
                :key="template.path"
                type="button"
                role="radio"
                :aria-checked="template.path === model"
                :tabindex="i === tabStop ? 0 : -1"
                :title="template.path"
                class="flex min-w-0 cursor-pointer flex-col gap-1 rounded-lg border-2 border-solid bg-transparent p-1.5 text-start focus-visible:-outline-offset-4"
                :class="
                    template.path === model
                        ? 'border-brand-500 bg-brand-50'
                        : 'border-line hover:border-ink-faint'
                "
                @click="model = template.path"
                @keydown="onKey"
            >
                <span
                    class="border-line bg-paper relative block aspect-[8.5/11] overflow-hidden rounded border-[1px] border-solid"
                >
                    <TemplateThumbnail
                        :path="template.path"
                        :name="templateName(template)"
                        :preview-of="previewOf"
                    >
                        <template #default="{ loading }">
                            <span
                                class="text-ink-faint flex h-full items-center justify-center p-2 text-center text-xs"
                            >
                                {{
                                    loading
                                        ? $t('resume.templatePicker.rendering')
                                        : templateName(template)
                                }}
                            </span>
                        </template>
                    </TemplateThumbnail>
                    <span
                        v-if="i === 0"
                        class="bg-primary absolute top-1 left-1 rounded px-1.5 py-0.5 text-[0.65rem] font-medium text-white"
                    >
                        {{ $t('resume.templatePicker.default') }}
                    </span>
                </span>
                <span class="text-ink truncate text-xs">{{ templateName(template) }}</span>
            </button>
        </div>
    </div>
</template>

<script setup lang="ts">
// Picks one of a kind's templates by its first page (sc-303). `templates` come
// in templatesOf order, so the first is the default.
import { useRovingRadio } from '../../composables/rovingFocus'
import { templateName, type DocumentEntry } from '../../shared/documents'
import TemplateThumbnail from './TemplateThumbnail.vue'

const props = defineProps<{
    id: string
    label: string
    templates: readonly DocumentEntry[]
    /** A document to show in each template's style rather than the template's own text (sc-413). */
    previewOf?: string
}>()
const model = defineModel<string>({ required: true })

const { tabStop, onKey } = useRovingRadio(
    () => props.templates.map((t) => t.path),
    () => model.value,
    (path) => (model.value = path),
)
</script>
