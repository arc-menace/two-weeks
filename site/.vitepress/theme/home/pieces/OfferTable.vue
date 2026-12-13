<script setup lang="ts">
// An application's "Pay over time" table and its pros and cons, drawn with invented numbers.
const COLUMNS = [
    { name: 'Listed', note: 'Listing', base: '$92K–$105K', yearly: '~$96K–$110K' },
    { name: 'Offer', note: 'Nov 6', base: '$98K', yearly: '~$104K' },
    { name: 'Your counter', note: 'Nov 10', base: '$108K', yearly: '~$115K' },
    { name: 'Revised offer', note: 'Nov 13', base: '$105K', yearly: '~$113K', final: true },
]

const REASONS = [
    { weight: '+4', text: 'Team I met was great' },
    { weight: '+3', text: 'Hybrid, two days in office' },
    { weight: '+2', text: 'Pay is above my target' },
    { weight: '−2', text: '30 minute commute', con: true },
]
</script>

<template>
    <div class="piece offer" role="figure" aria-label="Example offer comparison">
        <p id="offer-pay" class="heading">Pay over time</p>
        <!-- It scrolls sideways on a phone, so the keyboard has to be able to reach it. -->
        <div class="scroll" role="region" aria-labelledby="offer-pay" tabindex="0">
            <table>
                <thead>
                    <tr>
                        <td></td>
                        <th
                            v-for="col in COLUMNS"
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
                        <th scope="row">Base</th>
                        <td v-for="col in COLUMNS" :key="col.name" :class="{ final: col.final }">
                            {{ col.base }}
                        </td>
                    </tr>
                    <tr>
                        <th scope="row">Yearly</th>
                        <td v-for="col in COLUMNS" :key="col.name" :class="{ final: col.final }">
                            {{ col.yearly }}
                        </td>
                    </tr>
                </tbody>
            </table>
        </div>
        <p class="heading reasons-heading">Pros and cons <b>Score +7</b></p>
        <!-- `role`: Safari drops a list's semantics once its markers are styled away. -->
        <ul role="list">
            <li v-for="reason in REASONS" :key="reason.text" :class="{ con: reason.con }">
                <b>{{ reason.weight }}</b> {{ reason.text }}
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
