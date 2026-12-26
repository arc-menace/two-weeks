<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useText } from '../../i18n'
import {
    downloadUrl,
    INSTALLERS,
    installersFor,
    PLATFORM_NAMES,
    type Installer,
} from './installers'
import { REPO_URL } from '../github'
import { browserPlatform, type Platform } from './platform'
import { data as release } from './release.data'
import SendLink from './SendLink.vue'

const { t, locale } = useText()

// Null until mounted: detection never runs in the prerender, so the static page (and the
// page with JS off) is just the full list.
const platform = ref<Platform | null>(null)
const started = ref<Installer | null>(null)

onMounted(() => {
    platform.value = browserPlatform()
})

const detected = computed(() => (platform.value ? installersFor(platform.value) : []))

function buttonText(installer: Installer): string {
    const { forPlatform, installer: named } = t.value.download
    return detected.value.length === 1
        ? forPlatform({ platform: PLATFORM_NAMES[installer.platform] })
        : named({ installer: installer.label })
}

// Umami's tracker reads these on click. `detected` against `platform` shows who picked another OS's
// installer than the one offered (a Mac user getting the Windows one for a work PC).
function downloadEvent(installer: Installer, from: 'detected' | 'list') {
    return {
        'data-umami-event': 'download',
        'data-umami-event-platform': installer.platform,
        'data-umami-event-file': installer.file,
        'data-umami-event-from': from,
        'data-umami-event-detected': platform.value ?? 'none',
        'data-umami-event-version': release?.version ?? 'unknown',
    }
}

function meta(installer: Installer): string {
    const { installers, megabytes } = t.value.download
    const { detail } = installers[installer.id]
    const size = release?.assets[installer.file]?.megabytes
    return size ? `${detail} · ${megabytes({ size })}` : detail
}
</script>

<template>
    <h1>{{ t.download.title }}</h1>
    <p v-if="release" class="release-line">
        {{ t.download.release({ version: release.version, date: release.date[locale] }) }}
    </p>

    <div v-if="detected.length" class="detected">
        <div v-for="installer in detected" :key="installer.file" class="detected-option">
            <a
                class="button button-large"
                :href="downloadUrl(installer)"
                v-bind="downloadEvent(installer, 'detected')"
                @click="started = installer"
                >{{ buttonText(installer) }}</a
            >
            <span class="muted">{{ meta(installer) }}</span>
        </div>
    </div>
    <SendLink v-else-if="platform === 'unknown'" />

    <div role="status" aria-live="polite">
        <section v-if="started" class="next-step">
            <h2>{{ t.download.next }}</h2>
            <p>{{ t.download.installers[started.id].nextStep }}</p>
            <!-- It scrolls sideways on a phone, so the keyboard has to be able to reach it. -->
            <pre
                v-if="started.command"
                role="region"
                :aria-label="t.download.command"
                tabindex="0"
            ><code>{{ started.command }}</code></pre>
        </section>
    </div>

    <h2>{{ t.download.all }}</h2>
    <!-- `role`: Safari drops a list's semantics once its markers are styled away. -->
    <ul class="installer-list" role="list">
        <li v-for="installer in INSTALLERS" :key="installer.file">
            <a
                :href="downloadUrl(installer)"
                v-bind="downloadEvent(installer, 'list')"
                @click="started = installer"
                >{{ installer.label }}</a
            >
            <span class="muted">{{ meta(installer) }}</span>
            <span v-if="release?.assets[installer.file]?.sha256" class="sha">
                SHA-256 <code>{{ release.assets[installer.file]!.sha256 }}</code>
            </span>
        </li>
    </ul>

    <p class="muted">
        <a :href="`${REPO_URL}/releases/latest`">{{ t.download.releaseNotes }}</a>
        ·
        <a :href="`${REPO_URL}/releases`">{{ t.download.allReleases }}</a>
    </p>
</template>

<style scoped>
.release-line,
.muted {
    color: var(--ink-soft);
}

.detected {
    display: flex;
    flex-wrap: wrap;
    gap: 1rem 2rem;
    margin: 1.5rem 0 2rem;
}

.detected-option {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
    font-size: 0.9375rem;
}

.next-step {
    margin-bottom: 2rem;
    padding: 1rem 1.25rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
}

.next-step h2 {
    margin-top: 0;
}

.next-step p:last-child {
    margin-bottom: 0;
}

.installer-list {
    padding: 0;
    list-style: none;
}

.installer-list li {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 1rem;
    padding: 0.75rem 0;
    border-bottom: 1px solid var(--line);
}

.installer-list li + li {
    margin-top: 0;
}

.sha {
    flex-basis: 100%;
    color: var(--ink-soft);
    font-size: 0.8125rem;
}

.sha code {
    overflow-wrap: anywhere;
}
</style>
