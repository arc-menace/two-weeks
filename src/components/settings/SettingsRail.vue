<template>
    <nav :aria-label="$t('settings.settingsRail.label')" class="tw-srail">
        <ol class="tw-srail__list">
            <li v-for="group in groups" :key="group.id">
                <a
                    :href="`#${group.id}`"
                    class="tw-srail__item"
                    :class="{ 'tw-srail__item--active': group.id === active }"
                    :aria-current="group.id === active ? 'location' : undefined"
                    @click.prevent="emit('select', group.id)"
                >
                    <span class="tw-srail__dot" aria-hidden="true"></span>
                    {{ group.label }}
                </a>
            </li>
        </ol>
    </nav>
</template>

<script setup lang="ts">
// The settings page's vertical list of groups, drawn like the timeline: dots
// on a line, the group being read filled in.
defineProps<{
    groups: readonly { id: string; label: string }[]
    active: string
}>()

const emit = defineEmits<{
    select: [id: string]
}>()
</script>

<style scoped>
.tw-srail__list {
    --tw-dot: 0.625rem;
    list-style: none;
    margin: 0;
    padding: 0;
    position: relative;
}

/* One line through every dot, stopping at the first and last. */
.tw-srail__list::before {
    content: '';
    position: absolute;
    top: 1rem;
    bottom: 1rem;
    left: calc(0.5rem + var(--tw-dot) / 2 - 0.75px);
    width: 1.5px;
    background: currentColor;
    opacity: 0.22;
}

.tw-srail__item {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.375rem 0.5rem;
    border-radius: 0.5rem;
    color: var(--color-ink-soft);
    font-size: 0.875rem;
    line-height: 1.25rem;
    text-decoration: none;
    transition: color 150ms;
}

.tw-srail__item:hover {
    color: var(--color-ink);
}

.tw-srail__item:focus-visible {
    outline: 2px solid var(--color-brand-600);
    outline-offset: -2px;
}

.tw-srail__dot {
    width: var(--tw-dot);
    height: var(--tw-dot);
    flex: none;
    border-radius: 9999px;
    border: 1.5px solid var(--color-ink-faint);
    background: var(--color-paper);
    position: relative;
    transition:
        background-color 150ms,
        border-color 150ms,
        transform 150ms;
}

.tw-srail__item:hover .tw-srail__dot {
    transform: scale(1.15);
}

.tw-srail__item--active {
    color: var(--color-ink);
    font-weight: 600;
}

.tw-srail__item--active .tw-srail__dot {
    border-color: var(--color-brand-500);
    background: var(--color-brand-500);
}

@media (prefers-reduced-motion: reduce) {
    .tw-srail__item,
    .tw-srail__dot {
        transition: none;
    }
}
</style>
