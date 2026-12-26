<script setup lang="ts">
import { computed } from 'vue'
import { useText } from '../../../i18n'
import { RichText } from '../../../i18n/RichText'

// An application's "Pay over time" table and its pros and cons, drawn with invented numbers.
const { t } = useText()
const offer = computed(() => t.value.pieces.offer)
const columns = computed(() => {
    const { listed, offer: first, counter, revised } = offer.value.columns
    return [listed, first, counter, { ...revised, final: true }].map((col) => ({
        final: false,
        ...col,
    }))
})
const reasons = computed(() => {
    const { team, hybrid, pay, commute } = offer.value
    return [{ text: team }, { text: hybrid }, { text: pay }, { text: commute, con: true }]
})
</script>

<template>
    <div class="piece offer" role="figure" :aria-label="offer.label">
        <p id="offer-pay" class="heading">{{ offer.heading }}</p>
        <!-- It scrolls sideways on a phone, so the keyboard has to be able to reach it. -->
        <div class="scroll" role="region" aria-labelledby="offer-pay" tabindex="0">
            <table>
                <thead>
                    <tr>
                        <td></td>
                        <th
                            v-for="col in columns"
                            :key="col.name"
                            scope="col"
                            :class="{ final: col.final }"
                        >
                            {{ col.name }}<span>{{ col.note }}</span>
                        </th>
                    </tr>
                </thead>
                <tbody>
                    <tr>
                        <th scope="row">{{ offer.base }}</th>
                        <td v-for="col in columns" :key="col.name" :class="{ final: col.final }">
                            {{ col.base }}
                        </td>
                    </tr>
                    <tr>
                        <th scope="row">{{ offer.yearly }}</th>
                        <td v-for="col in columns" :key="col.name" :class="{ final: col.final }">
                            {{ col.yearly }}
                        </td>
                    </tr>
                </tbody>
            </table>
        </div>
        <p class="heading reasons-heading">
            <RichText :text="offer.reasons"
                ><template #b="{ text }"
                    ><b>{{ text }}</b></template
                ></RichText
            >
        </p>
        <!-- `role`: Safari drops a list's semantics once its markers are styled away. -->
        <ul role="list">
            <li v-for="reason in reasons" :key="reason.text" :class="{ con: reason.con }">
                <RichText :text="reason.text"
                    ><template #b="{ text }"
                        ><b>{{ text }}</b></template
                    ></RichText
                >
            </li>
        </ul>
    </div>
</template>

<style scoped>
.offer {
    padding: 1rem 1.1rem;
    box-shadow: var(--shadow);
    font-size: 0.8125rem;
    line-height: 1.4;
}

.heading {
    margin: 0 0 0.5rem;
    color: var(--ink-soft);
    font-size: 0.875rem;
}

.heading b {
    margin-inline-start: 0.4rem;
    color: var(--link);
}

.scroll {
    overflow-x: auto;
}

table {
    width: 100%;
    border-collapse: collapse;
    white-space: nowrap;
}

th,
td {
    padding: 0.4rem 0.6rem;
    text-align: start;
}

thead th {
    font-weight: 650;
}

thead th span {
    display: block;
    color: var(--ink-faint);
    font-size: 0.6875rem;
    font-weight: 400;
}

tbody th {
    padding-inline-start: 0;
    color: var(--ink-soft);
    font-weight: 400;
}

tbody tr {
    border-top: 1px solid var(--line);
}

.final {
    background: var(--accent-soft);
    font-weight: 650;
}

thead .final {
    border-radius: 8px 8px 0 0;
}

.reasons-heading {
    margin-top: 1rem;
}

ul {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    margin: 0;
    padding: 0;
    list-style: none;
}

li {
    padding: 0.25rem 0.6rem;
    border: 1px solid var(--line);
    border-radius: 8px;
}

li b {
    margin-inline-end: 0.25rem;
    color: var(--link);
}

li.con b {
    color: var(--danger);
}
</style>
