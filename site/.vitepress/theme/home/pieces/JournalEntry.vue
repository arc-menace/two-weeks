<script setup lang="ts">
import { computed } from 'vue'
import { useText } from '../../../i18n'
import { LOGOS } from '../logos'

// A work experience in the journal with three of its entries, drawn with invented data. The
// home page lays the AI interview over the lower two, so the first is the one it drafts.
const { t } = useText()

interface Entry {
    kind: string
    title: string
    dates: string
    metrics?: Record<string, { figure: string; label: string }>
    body: string
    tags: Record<string, string>
}
const entries = computed<Entry[]>(() => Object.values(t.value.pieces.journal.entries))
</script>

<template>
    <div class="piece journal" role="figure" :aria-label="t.pieces.journal.label">
        <div class="job">
            <img class="logo-mark" :src="LOGOS.riverbend" alt="" />
            <p>
                <strong>{{ t.pieces.journal.job }}</strong>
                <span>{{ t.pieces.journal.employer }}</span>
            </p>
        </div>
        <div v-for="entry in entries" :key="entry.title" class="entry">
            <p class="entry-head">
                <span class="kind">{{ entry.kind }}</span>
                <strong>{{ entry.title }}</strong>
                <span class="dates">{{ entry.dates }}</span>
            </p>
            <p v-if="entry.metrics" class="metrics">
                <span v-for="{ figure, label } in entry.metrics" :key="label">
                    <b>{{ figure }}</b> {{ label }}
                </span>
            </p>
            <p class="body">{{ entry.body }}</p>
            <p class="tags">
                <span v-for="tag in entry.tags" :key="tag">{{ tag }}</span>
            </p>
        </div>
    </div>
</template>

<style scoped>
.journal {
    padding: 1rem 1.1rem;
    box-shadow: var(--shadow);
    font-size: 0.8125rem;
    line-height: 1.4;
}

p {
    margin: 0;
}

.job {
    display: flex;
    align-items: center;
    gap: 0.7rem;
}

.job .logo-mark {
    width: 2.25rem;
    height: 2.25rem;
}

.job p {
    display: flex;
    flex-direction: column;
}

.job strong {
    font-size: 0.9375rem;
    font-weight: 650;
}

.job p span,
.dates {
    color: var(--ink-soft);
}

.entry {
    margin-top: 0.75rem;
    padding: 0.7rem 0.8rem;
    border: 1px solid var(--line);
    border-radius: 10px;
}

.entry-head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0.2rem 0.5rem;
}

.entry-head strong {
    font-weight: 650;
}

.kind {
    padding: 0.05rem 0.5rem;
    border-radius: 999px;
    background: var(--accent-soft);
    color: var(--link);
    font-size: 0.6875rem;
    font-weight: 700;
}

.dates {
    font-size: 0.75rem;
}

.metrics {
    display: flex;
    flex-wrap: wrap;
    gap: 0.2rem 1.1rem;
    margin-top: 0.4rem;
    color: var(--ink-soft);
}

.metrics b {
    color: var(--link);
    font-size: 1.125rem;
    font-weight: 700;
}

.body {
    margin-top: 0.3rem;
}

.tags {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
    margin-top: 0.5rem;
}

.tags span {
    padding: 0.05rem 0.5rem;
    border-radius: 999px;
    background: var(--surface);
    font-size: 0.6875rem;
}
</style>
