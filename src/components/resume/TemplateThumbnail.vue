<template>
    <img
        v-if="url"
        :src="url"
        :alt="$t('resume.templateThumbnail.alt', { name })"
        class="block h-auto w-full bg-white"
        draggable="false"
    />
    <slot v-else :loading="loading" />
</template>

<script setup lang="ts">
// A template's first page (sc-303), or the slot while it renders or when it fails.
// Asks again on every mount, so an edited template shows its new look. With
// `previewOf`, that document in the template's style takes its place once it
// renders (sc-413), the template's own page showing until then or if it fails.
import { ref, watch } from 'vue'
import { styleThumbnail, templateThumbnail } from '../../composables/templateThumbnails'

const props = defineProps<{ path: string; name: string; previewOf?: string }>()

const url = ref<string | null>(null)
const loading = ref(true)

watch(
    () => [props.path, props.previewOf] as const,
    ([path, previewOf]) => {
        url.value = null
        loading.value = true
        const current = () => path === props.path && previewOf === props.previewOf
        let styled = false
        void templateThumbnail(path).then((found) => {
            if (!current() || styled) return
            url.value = found
            if (!previewOf || found) loading.value = false
        })
        if (!previewOf) return
        void styleThumbnail(previewOf, path).then((found) => {
            if (!current()) return
            if (found) {
                styled = true
                url.value = found
            }
            loading.value = false
        })
    },
    { immediate: true },
)
</script>
