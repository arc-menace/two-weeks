<template>
    <PdfFilePreview
        :view-key="viewKey"
        :load="() => api.readApplicationPdf(linkId)"
        :version="version"
    />
</template>

<script setup lang="ts">
// A linked PDF's read-only tab (sc-300), rereading when main says its watched file changed (sc-323).
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import PdfFilePreview from './PdfFilePreview.vue'

type LinkedPdfApi = Pick<
    Window['api'],
    | 'readApplicationPdf'
    | 'watchApplicationPdf'
    | 'unwatchApplicationPdf'
    | 'onApplicationPdfChanged'
>

const props = withDefaults(
    defineProps<{
        viewKey: string
        linkId: string
        api?: LinkedPdfApi
    }>(),
    { api: () => window.api },
)

const version = ref(0)

// The release waits for the watch, so one still being set up isn't left behind.
let watching: Promise<void> = Promise.resolve()
function release(linkId: string) {
    void watching.then(() => props.api.unwatchApplicationPdf(linkId)).catch(() => {})
}

watch(
    () => props.linkId,
    (linkId, previous) => {
        if (previous) release(previous)
        // Only a reread hint: without it the tab still shows the file as it opened.
        watching = props.api.watchApplicationPdf(linkId).catch(() => {})
    },
    { immediate: true },
)

let stopListening = () => {}
onMounted(() => {
    stopListening = props.api.onApplicationPdfChanged((linkId) => {
        if (linkId === props.linkId) version.value++
    })
})
onBeforeUnmount(() => {
    stopListening()
    release(props.linkId)
})
</script>
