<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import FaIcon from '../home/FaIcon.vue'
import { downloadLink, type DownloadLink } from './sendLink'

// Shown only once the page has detected a phone, so it is always mounted in a browser.
const link = ref<DownloadLink | null>(null)
const canShare = ref(false)
const copied = ref(false)
let copiedTimer: ReturnType<typeof setTimeout> | undefined

onMounted(() => {
    link.value = downloadLink(location.origin)
    canShare.value = typeof navigator.share === 'function'
})

onUnmounted(() => clearTimeout(copiedTimer))

async function share() {
    if (!link.value) return
    try {
        await navigator.share({ title: link.value.title, url: link.value.url })
    } catch (err) {
        // Closing the share sheet is an AbortError; any other failure falls back to copying.
        if (!(err instanceof DOMException && err.name === 'AbortError')) await copy()
    }
}

async function copy() {
    if (!link.value) return
    try {
        await navigator.clipboard.writeText(link.value.url)
    } catch {
        // No clipboard access: the address is on the page to copy by hand.
        return
    }
    // Cleared after a moment, so a second copy is announced again.
    copied.value = true
    clearTimeout(copiedTimer)
    copiedTimer = setTimeout(() => (copied.value = false), 4000)
}
</script>

<template>
    <div v-if="link" class="send-link">
        <p>
            two weeks is a desktop app for macOS, Windows and Linux. Open
            <strong>{{ link.shown }}</strong> on your computer to download it, or send yourself the
            link.
        </p>
        <div class="send-actions">
            <!-- The tracker counts each click from these attributes, whether or not the link is
                 then sent. -->
            <button
                v-if="canShare"
                type="button"
                class="button button-large"
                data-umami-event="download-link-sent"
                data-umami-event-method="share"
                @click="share"
            >
                <FaIcon name="share-nodes" /> Share link
            </button>
            <button
                v-else
                type="button"
                class="button button-large"
                data-umami-event="download-link-sent"
                data-umami-event-method="copy"
                @click="copy"
            >
                <FaIcon name="copy" /> Copy link
            </button>
            <a
                :href="link.mailto"
                class="send-email"
                data-umami-event="download-link-sent"
                data-umami-event-method="email"
                ><FaIcon name="envelope" /> Email it to yourself</a
            >
        </div>
        <p role="status" class="send-status">{{ copied ? 'Link copied.' : '' }}</p>
    </div>
</template>

<style scoped>
.send-link {
    margin: 1.5rem 0 2rem;
}

.send-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 1rem 1.5rem;
}

.send-actions .button {
    display: inline-flex;
    align-items: center;
    gap: 0.6rem;
}

.send-email {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    padding-block: 0.6rem;
}

.send-status {
    min-height: 1.5em;
    margin-block-end: 0;
    color: var(--ink-soft);
}
</style>
