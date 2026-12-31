<template>
    <Transition name="tw-reveal" :css="animate">
        <div v-if="open" class="tw-nav-reveal mt-0.5 flex flex-none flex-col gap-0.5">
            <slot />
        </div>
    </Transition>
</template>

<script setup lang="ts">
// The rows under a folder or an application in the Documents panel, growing out from under it.
defineProps<{
    open: boolean
    /** False opens and closes at once, as a search does. */
    animate: boolean
}>()
</script>

<style scoped>
/* Clip, not tw-reveal's hidden: focusing a new folder's name field would scroll a hidden box. */
.tw-nav-reveal.tw-reveal-enter-active,
.tw-nav-reveal.tw-reveal-leave-active {
    overflow: clip;
    /* Which leaves a flex item as tall as its rows unless told. */
    min-height: 0;
}
</style>

<!-- Not scoped: `useSectionFold` sets the attribute on the panel around these. -->
<style>
[data-nav-measure] .tw-nav-reveal {
    transition: none !important;
}

[data-nav-measure='end'] .tw-nav-reveal {
    height: auto !important;
    margin-top: 0.125rem !important;
}

[data-nav-measure='end'] .tw-nav-reveal.tw-reveal-leave-active {
    display: none;
}
</style>
