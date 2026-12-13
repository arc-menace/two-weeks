<template>
    <!-- The dev log window (main/app/window.ts openLogWindow). -->
    <div class="bg-paper text-ink flex h-screen flex-col">
        <div class="border-line flex flex-wrap items-center gap-3 border-b px-3 py-2 text-sm">
            <input
                v-model="query"
                type="search"
                :placeholder="$t('dev.logWindow.filter')"
                :aria-label="$t('dev.logWindow.filter')"
                class="border-line bg-card min-w-0 flex-1 rounded border px-2 py-1"
            />
            <select
                v-model="minLevel"
                :aria-label="$t('dev.logWindow.level')"
                class="border-line bg-card rounded border px-2 py-1"
            >
                <option value="debug">{{ $t('dev.logWindow.levels.debug') }}</option>
                <option value="info">{{ $t('dev.logWindow.levels.info') }}</option>
                <option value="warn">{{ $t('dev.logWindow.levels.warn') }}</option>
                <option value="error">{{ $t('dev.logWindow.levels.error') }}</option>
            </select>
            <select
                v-model="source"
                :aria-label="$t('dev.logWindow.source')"
                class="border-line bg-card rounded border px-2 py-1"
            >
                <option value="all">{{ $t('dev.logWindow.sources.all') }}</option>
                <option value="main">{{ $t('dev.logWindow.sources.main') }}</option>
                <option value="renderer">{{ $t('dev.logWindow.sources.renderer') }}</option>
            </select>
            <button
                type="button"
                class="border-line hover:bg-raised rounded border px-2 py-1"
                @click="entries = []"
            >
                {{ $t('dev.logWindow.clear') }}
            </button>
        </div>
        <div
            ref="scroller"
            class="min-h-0 flex-1 overflow-y-auto px-3 py-2 font-mono text-xs"
            @scroll="onScroll"
        >
            <div
                v-for="entry in shown"
                :key="entry.id"
                class="break-all whitespace-pre-wrap"
                :class="LEVEL_CLASS[entry.level]"
            >
                <span class="text-ink-faint">{{ entry.time.slice(11, 23) }}</span>
                {{ entry.level.toUpperCase().padEnd(5) }} [{{ entry.source }}] {{ entry.message }}
            </div>
        </div>
        <div class="border-line text-ink-soft border-t px-3 py-1 text-xs">
            {{
                file ? $t('dev.logWindow.alsoWrittenTo', { file }) : $t('dev.logWindow.notWritten')
            }}
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, useTemplateRef, watch } from 'vue'

import { t } from '../../i18n'
import type { LogEntry, LogLevel, LogSource } from '../../shared/logs'

// The window would slow down long before this; the file keeps everything.
const MAX_ENTRIES = 5000
const RANK: Record<LogLevel, number> = { debug: 0, info: 1, warn: 2, error: 3 }
const LEVEL_CLASS: Record<LogLevel, string> = {
    debug: 'text-ink-faint',
    info: '',
    warn: 'text-warning',
    error: 'text-danger',
}

const entries = ref<LogEntry[]>([])
const file = ref<string | null>(null)
const query = ref('')
const minLevel = ref<LogLevel>('debug')
const source = ref<LogSource | 'all'>('all')
const scroller = useTemplateRef('scroller')
// Follows new lines only while scrolled to the bottom, so reading back isn't yanked away.
const following = ref(true)

const shown = computed(() => {
    const needle = query.value.trim().toLowerCase()
    return entries.value.filter(
        (entry) =>
            RANK[entry.level] >= RANK[minLevel.value] &&
            (source.value === 'all' || entry.source === source.value) &&
            (!needle || entry.message.toLowerCase().includes(needle)),
    )
})

function onScroll() {
    const el = scroller.value
    if (el) following.value = el.scrollHeight - el.scrollTop - el.clientHeight < 24
}

watch(shown, async () => {
    if (!following.value) return
    await nextTick()
    const el = scroller.value
    if (el) el.scrollTop = el.scrollHeight
})

function add(entry: LogEntry) {
    entries.value.push(entry)
    if (entries.value.length > MAX_ENTRIES)
        entries.value.splice(0, entries.value.length - MAX_ENTRIES)
}

// Subscribed before the backlog read, then deduped by id, so nothing logged in between is lost.
const pending: LogEntry[] = []
let loaded = false
const unsubscribe = window.api.onLog((entry) => (loaded ? add(entry) : pending.push(entry)))
onUnmounted(unsubscribe)

onMounted(async () => {
    document.title = t('dev.logWindow.documentTitle')
    const snapshot = await window.api.getLogs()
    file.value = snapshot.file
    entries.value = snapshot.entries.slice(-MAX_ENTRIES)
    const lastId = snapshot.entries.at(-1)?.id ?? 0
    for (const entry of pending) if (entry.id > lastId) add(entry)
    loaded = true
})
</script>
