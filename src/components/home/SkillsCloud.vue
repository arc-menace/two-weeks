<template>
    <section class="bg-card rounded-card shadow-card flex flex-col gap-3 p-4">
        <div>
            <h2 class="text-base font-semibold">{{ $t('home.skillsCloud.heading') }}</h2>
            <p class="text-ink-soft text-sm">{{ summary }}</p>
        </div>

        <ul
            v-if="applications >= MIN_SKILL_APPLICATIONS"
            class="m-0 flex list-none flex-wrap items-baseline gap-x-3 gap-y-1 p-0"
        >
            <li v-for="skill in shown" :key="skill.name">
                <span
                    class="skill-word leading-tight"
                    :style="wordStyle(skill.count)"
                    :title="
                        $t('home.skillsCloud.wordTitle', {
                            count: formatNumber(skill.count),
                            total: formatNumber(applications),
                        })
                    "
                >
                    {{ skill.name }}
                </span>
            </li>
        </ul>

        <p v-else class="text-ink-soft text-sm">
            {{ $t('home.skillsCloud.tooFew', { count: MIN_SKILL_APPLICATIONS }) }}
        </p>
    </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'

import { compareText, formatNumber, t } from '../../i18n'
import { MIN_SKILL_APPLICATIONS, type SkillCount } from '../../shared/applicationStats'

const props = defineProps<{ skills: SkillCount[]; applications: number }>()

const MAX_WORDS = 30

const shown = computed(() =>
    props.skills.slice(0, MAX_WORDS).sort((a, b) => compareText()(a.name, b.name)),
)

const summary = computed(() => {
    return t(
        'home.skillsCloud.summary',
        { count: formatNumber(props.applications) },
        props.applications,
    )
})

/** Size and weight on a square-root scale, so one common skill doesn't dwarf the rest. */
function wordStyle(count: number) {
    const max = props.skills[0]?.count ?? 1
    const weight = max <= 1 ? 0 : Math.sqrt((count - 1) / (max - 1))
    return {
        fontSize: `${0.8 + weight * 0.9}rem`,
        fontWeight: weight > 0.5 ? 600 : 500,
        // Floor of 0.85: any fainter and the smallest words drop under 4.5:1.
        opacity: 0.85 + weight * 0.15,
    }
}
</script>

<style scoped>
.skill-word {
    color: var(--color-brand-600);
}
</style>
