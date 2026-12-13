<script setup lang="ts">
import FaIcon from '../FaIcon.vue'

// The AI interview in miniature, with an invented exchange. The journal entry is a draft because
// the app saves nothing until the user does. `compact` drops the second question for the hero.
defineProps<{ compact?: boolean }>()
</script>

<template>
    <div class="piece chat" role="figure" aria-label="Example AI interview">
        <p class="who"><FaIcon name="robot" /> Interview: Volunteer Coordinator</p>
        <p class="bubble ai">What changed after you took over volunteer sign-ups?</p>
        <p class="bubble me">
            Weekend volunteers went up 62% in six months. I moved sign-ups online and texted a
            reminder the day before each shift.
        </p>
        <p v-if="!compact" class="bubble ai">How many volunteers do you have now?</p>
        <p v-if="!compact" class="bubble me">About 1,400 active.</p>
        <p class="saved">
            <FaIcon name="circle-check" /> Drafted for your journal: “Rebuilt the volunteer sign-up”
        </p>
    </div>
</template>

<style scoped>
.chat {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
    padding: 0.9rem 1rem;
    border-color: var(--ai-line);
    box-shadow: var(--shadow-lift);
    font-size: 0.8125rem;
    line-height: 1.4;
}

p {
    margin: 0;
}

.who {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    color: var(--ai);
    font-weight: 650;
}

.bubble {
    max-width: 88%;
    padding: 0.45rem 0.7rem;
    border-radius: 12px;
}

.ai {
    align-self: flex-start;
    border: 1px solid var(--line);
    border-bottom-left-radius: 4px;
}

.me {
    align-self: flex-end;
    border-bottom-right-radius: 4px;
    background: var(--accent-soft);
}

.saved {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    margin-top: 0.2rem;
    color: var(--link);
    font-size: 0.75rem;
    font-weight: 600;
}
</style>
