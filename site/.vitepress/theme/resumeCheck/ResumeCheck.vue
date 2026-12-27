<script setup lang="ts">
// Reads a resume in the visitor's browser and shows what a parser gets from it. The file is never
// sent anywhere (privacy.md says so), so nothing here may report its name or contents.
import { withBase } from 'vitepress'
import {
    computed,
    nextTick,
    onBeforeUnmount,
    onMounted,
    ref,
    shallowRef,
    useTemplateRef,
} from 'vue'
import { REPO_URL } from '../github'
import FaIcon from '../home/FaIcon.vue'
import type { Checked, CheckFailure } from './check'

// English only until the page is settled, so its text isn't in the catalogs yet (docs/build.md).
const FAILURES: Record<CheckFailure | 'load', string> = {
    locked: 'That PDF has a password, so it can’t be read. Save a copy without one and try that.',
    notPdf: 'That file isn’t a PDF this page can open. In Word or Google Docs, export your resume as a PDF first.',
    tooLong: 'That PDF is more than 12 pages. Is it your resume?',
    failed: 'Something in that PDF stopped it from being read. Try exporting it again.',
    load: 'That didn’t finish loading. Check your connection and try again.',
}

const SAMPLES = [
    { file: 'one-column-resume.pdf', label: 'One column' },
    { file: 'two-column-resume.pdf', label: 'Two columns' },
]

const ready = ref(false)
const reading = ref(false)
const dragging = ref(false)
const problem = ref('')
const fileName = ref('')
const checked = shallowRef<Checked | null>(null)
const picker = useTemplateRef<HTMLInputElement>('picker')
const heading = useTemplateRef<HTMLElement>('heading')
const alert = useTemplateRef<HTMLElement>('alert')
const pages = useTemplateRef<HTMLCanvasElement[]>('pages')
// A slow file that finishes after a newer one was picked is dropped.
let run = 0

const load = () => import('./check')

onMounted(() => {
    // Everything arrives up front, so the page keeps working with the network off.
    load()
        .then(({ prepare }) => prepare())
        .then(() => (ready.value = true))
        .catch(() => {})
})
onBeforeUnmount(() => {
    run++
    checked.value?.close()
})

async function check(name: string, bytes: () => Promise<ArrayBuffer>) {
    const mine = ++run
    reading.value = true
    problem.value = ''
    const checker = await load().catch(() => null)
    if (mine !== run) return
    if (!checker) return fail('load')
    const file = await bytes().catch(() => null)
    if (mine !== run) return
    if (!file) return fail('load')
    try {
        const result = await checker.checkResume(new Uint8Array(file))
        if (mine !== run) return result.close()
        checked.value?.close()
        checked.value = result
        fileName.value = name
        reading.value = false
        await nextTick()
        heading.value?.focus({ preventScroll: true })
        heading.value?.scrollIntoView({ block: 'start' })
        for (const [i, canvas] of (pages.value ?? []).entries()) {
            if (mine !== run) return
            // A page that can't be drawn leaves its frame blank; the text beside it still stands.
            await result.draw(i + 1, canvas, canvas.clientWidth).catch(() => {})
        }
    } catch (error) {
        if (mine === run) fail(error instanceof checker.CheckError ? error.reason : 'failed')
    }
}

function fail(reason: CheckFailure | 'load') {
    reading.value = false
    checked.value?.close()
    checked.value = null
    problem.value = FAILURES[reason]
    // The results this replaced may have scrolled the message out of view.
    void nextTick(() => alert.value?.scrollIntoView({ block: 'center' }))
}

function checkFile(file: File | null | undefined) {
    if (file) void check(file.name, () => file.arrayBuffer())
}

function onPick(event: Event) {
    const input = event.target as HTMLInputElement
    checkFile(input.files?.[0])
    // So picking the same file again, after a fix, is still a change.
    input.value = ''
}

function onDrop(event: DragEvent) {
    dragging.value = false
    checkFile(event.dataTransfer?.files[0])
}

function checkSample({ file, label }: (typeof SAMPLES)[number]) {
    void check(`Sample: ${label.toLowerCase()}`, () =>
        fetch(withBase(`/samples/${file}`)).then((response) => {
            if (!response.ok) throw new Error(`${response.status}`)
            return response.arrayBuffer()
        }),
    )
}

const details = computed(() => {
    const found = checked.value?.found
    if (!found) return []
    return [
        { label: 'Name', value: found.name },
        { label: 'Email', value: found.email },
        { label: 'Phone', value: found.phone },
        { label: 'Location', value: found.location },
        // Not every resume has one, so its absence isn't shown as a miss.
        ...(found.link ? [{ label: 'Link', value: found.link }] : []),
        { label: 'Sections', value: found.sections.join(', ') },
    ]
})

const warnings = computed(() => {
    if (!checked.value) return []
    const { found, images, unreadable } = checked.value
    return [
        !found &&
            'There’s no text in this PDF for a parser to read. It’s probably a scan or a picture.',
        found &&
            !found.jobs.length &&
            'No jobs were found. They need a heading like “Experience” above them, on its own line.',
        unreadable > 0 &&
            `${count(unreadable, 'character has', 'characters have')} no text behind them. Icons and some fonts do this.`,
        found &&
            images > 0 &&
            `${count(images, 'image', 'images')} in this PDF. A parser can’t read any text inside.`,
    ].filter((text) => typeof text === 'string')
})

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
</script>

<template>
    <div class="intro">
        <h1>See what a parser reads from your resume</h1>
        <p class="lead">
            Hiring software often turns your PDF into plain text and tries to pick out your name,
            jobs and dates. Pick your resume and see what comes out.
        </p>

        <div
            class="drop"
            :class="{ over: dragging }"
            @dragover.prevent="dragging = true"
            @dragleave="dragging = false"
            @drop.prevent="onDrop"
        >
            <input
                id="resume-file"
                ref="picker"
                type="file"
                accept="application/pdf,.pdf"
                class="visually-hidden"
                tabindex="-1"
                aria-hidden="true"
                @change="onPick"
            />
            <button
                type="button"
                class="button button-large"
                :disabled="reading"
                @click="picker?.click()"
            >
                {{
                    reading ? 'Reading…' : checked ? 'Choose another PDF' : 'Choose your resume PDF'
                }}
            </button>
            <p class="private">
                <FaIcon name="lock" />
                <span
                    ><strong>Your resume isn’t uploaded.</strong> It’s read in this browser tab.
                    <span class="offline" :class="{ ready }"
                        >Turn off your wifi first if you’d like. It still works.</span
                    ></span
                >
            </p>
            <p class="samples">
                <span>No PDF handy? Try a sample:</span>
                <button
                    v-for="sample in SAMPLES"
                    :key="sample.file"
                    type="button"
                    :disabled="reading"
                    @click="checkSample(sample)"
                >
                    {{ sample.label }}
                </button>
            </p>
        </div>
        <p ref="alert" role="alert" class="problem">{{ problem }}</p>
    </div>

    <section v-if="checked" class="results" aria-labelledby="result-heading">
        <header class="result-head">
            <h2 id="result-heading" ref="heading" tabindex="-1">What the parser got</h2>
            <p class="muted">{{ fileName }}, {{ count(checked.pages, 'page', 'pages') }}</p>
        </header>

        <div class="read">
            <template v-if="checked.found">
                <dl class="sheet">
                    <div v-for="{ label, value } in details" :key="label">
                        <dt>{{ label }}</dt>
                        <dd v-if="value">{{ value }}</dd>
                        <dd v-else class="missing">Not found</dd>
                    </div>
                    <div v-if="!checked.found.jobs.length">
                        <dt>Jobs</dt>
                        <dd class="missing">Not found</dd>
                    </div>
                    <div v-for="(job, i) in checked.found.jobs" :key="`job-${i}`">
                        <dt>Job {{ i + 1 }}</dt>
                        <dd>
                            <strong v-if="job.title">{{ job.title }}</strong>
                            <span v-else class="missing">No job title found</span>
                            <span v-if="job.company">{{ job.company }}</span>
                            <span v-else class="missing">No company found</span>
                            <span v-if="job.date">{{ job.date }}</span>
                            <span v-else class="missing">No dates found</span>
                            <span class="muted">{{
                                count(job.points, 'bullet point', 'bullet points')
                            }}</span>
                        </dd>
                    </div>
                    <div v-if="!checked.found.schools.length">
                        <dt>Education</dt>
                        <dd class="missing">Not found</dd>
                    </div>
                    <div v-for="(school, i) in checked.found.schools" :key="`school-${i}`">
                        <dt>
                            {{
                                checked.found.schools.length > 1
                                    ? `Education ${i + 1}`
                                    : 'Education'
                            }}
                        </dt>
                        <dd>
                            <strong v-if="school.school">{{ school.school }}</strong>
                            <span v-else class="missing">No school found</span>
                            <span v-if="school.degree">{{ school.degree }}</span>
                            <span v-if="school.date">{{ school.date }}</span>
                            <span v-else class="missing">No date found</span>
                        </dd>
                    </div>
                    <div>
                        <dt>Skills</dt>
                        <dd v-if="checked.found.skills.length">
                            <span v-for="(skill, i) in checked.found.skills" :key="i">{{
                                skill
                            }}</span>
                        </dd>
                        <dd v-else class="missing">Not found</dd>
                    </div>
                </dl>
                <p class="muted note">
                    Check these against your resume. A wrong value matters as much as a missing one.
                </p>
            </template>

            <ul v-if="warnings.length" class="warnings" role="list">
                <li v-for="warning in warnings" :key="warning">
                    <FaIcon name="triangle-exclamation" /><span>{{ warning }}</span>
                </li>
            </ul>

            <aside class="app">
                <p>
                    <strong>two weeks runs this check on every resume you make.</strong> It’s a free
                    desktop app for your whole job search.
                </p>
                <a
                    :href="withBase('/download')"
                    class="button"
                    data-umami-event="download-cta"
                    data-umami-event-from="resume-check"
                    >Get two weeks</a
                >
            </aside>
        </div>

        <div class="original">
            <h3>Your PDF</h3>
            <canvas
                v-for="n in checked.pages"
                :key="`${fileName}-${n}`"
                ref="pages"
                width="850"
                height="1100"
                role="img"
                :aria-label="`Page ${n} of your PDF`"
            />
        </div>

        <div v-if="checked.lines.length" class="text">
            <h3>The text, in the order it was read</h3>
            <p class="muted">
                If two unrelated things share a line here, the parser ran your columns together.
            </p>
            <ol>
                <li v-for="(line, i) in checked.lines" :key="i">{{ line }}</li>
            </ol>
        </div>
    </section>

    <section class="prose about">
        <h2>If it came out scrambled</h2>
        <ul>
            <li>
                Use one column. Text that sits side by side can be read straight across, so two
                columns turn into one jumbled line.
            </li>
            <li>
                Give sections plain names on their own line: Experience, Education, Skills. “Where
                I’ve worked” may not be recognized.
            </li>
            <li>
                Export the PDF from the program you wrote it in. A scan or a picture of a resume has
                no text to read.
            </li>
        </ul>
        <h2>What this can’t tell you</h2>
        <p>
            This is one parser. Employers use others, and those can read the same file differently,
            so there’s no score here. It works best on resumes in English, and it can get a fine
            resume wrong.
        </p>
        <p>
            The parser comes from <a href="https://github.com/xitanggg/open-resume">OpenResume</a>,
            and PDFs are opened with <a href="https://github.com/mozilla/pdf.js">PDF.js</a>. Both
            are open source, and so is <a :href="REPO_URL">this page</a>.
        </p>
    </section>
</template>

<style scoped>
.intro {
    max-width: 44rem;
}

h1 {
    margin: 0 0 1rem;
    font-size: clamp(2rem, 6vw, 2.75rem);
    font-weight: 800;
    line-height: 1.1;
    letter-spacing: -0.02em;
    text-wrap: balance;
}

.lead {
    margin: 0 0 1.5rem;
    color: var(--ink-soft);
    font-size: 1.125rem;
    text-wrap: pretty;
}

.muted {
    margin: 0;
    color: var(--ink-soft);
    font-size: 0.9375rem;
}

.drop {
    padding: 1.5rem;
    border: 1.5px dashed var(--ink-faint);
    border-radius: var(--radius-lg);
}

.drop.over {
    border-color: var(--accent);
    background: var(--accent-soft);
}

.drop p {
    margin: 1rem 0 0;
}

.private {
    display: flex;
    gap: 0.6rem;
}

.private .fa {
    margin-top: 0.3em;
    color: var(--link);
}

/* Held in place while the checker loads, so the box doesn't grow under a thumb. */
.offline:not(.ready) {
    visibility: hidden;
}

.samples {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    column-gap: 0.75rem;
    color: var(--ink-soft);
    font-size: 0.9375rem;
}

.samples button {
    padding: 0.35rem 0;
    border: 0;
    background: none;
    color: var(--link);
    text-decoration: underline;
    text-underline-offset: 0.15em;
    cursor: pointer;
}

@media (pointer: coarse) {
    .samples button {
        min-height: 2.75rem;
    }

    .app .button {
        padding-block: 0.65rem;
    }
}

.problem {
    margin: 1rem 0 0;
    color: var(--danger);
    font-weight: 600;
}

.problem:empty {
    display: none;
}

.results {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 2rem;
    margin-top: 2.5rem;
    padding-top: 2.5rem;
    border-top: 1px solid var(--line);
}

/* The PDF beside what was read from it. */
@media (min-width: 60rem) {
    .results {
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
        grid-template-rows: auto auto 1fr;
        gap: 2rem 3rem;
    }

    .result-head {
        grid-column: 1 / -1;
    }

    .original {
        grid-row: 2 / 4;
        grid-column: 1;
    }
}

.results h2 {
    margin: 0 0 0.25rem;
    font-size: 1.75rem;
    line-height: 1.2;
    letter-spacing: -0.01em;
}

.results h3 {
    margin: 0 0 0.75rem;
    font-size: 1.1875rem;
}

.result-head .muted {
    overflow-wrap: anywhere;
}

/* A spreadsheet's rows: label cell, value cell. */
.sheet {
    margin: 0 0 0.75rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    overflow: hidden;
}

.sheet > div {
    display: grid;
    grid-template-columns: 6.75rem minmax(0, 1fr);
}

.sheet > div + div {
    border-top: 1px solid var(--line);
}

.sheet dt {
    padding: 0.6rem 0.75rem;
    border-inline-end: 1px solid var(--line);
    background: var(--surface);
    color: var(--ink-soft);
    font-size: 0.9375rem;
}

.sheet dd {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0.6rem 0.75rem;
    overflow-wrap: anywhere;
}

.missing {
    color: var(--danger);
    font-weight: 600;
}

.warnings {
    display: grid;
    gap: 0.75rem;
    margin: 0;
    padding: 0;
    list-style: none;
}

.note + .warnings {
    margin-top: 1.25rem;
}

.warnings li {
    display: flex;
    gap: 0.6rem;
}

.warnings .fa {
    margin-top: 0.3em;
    color: var(--warning);
}

.app {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    margin-top: 1.5rem;
    padding: 1.25rem;
    border-radius: var(--radius-lg);
    background: var(--accent-soft);
}

.app p {
    flex: 1 1 14rem;
    margin: 0;
}

canvas {
    display: block;
    width: 100%;
    height: auto;
    border: 1px solid var(--line);
    background: #fff;
}

canvas + canvas {
    margin-top: 1rem;
}

.text ol {
    margin: 0.75rem 0 0;
    padding: 0.75rem 0;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    font-family: var(--mono);
    font-size: 0.8125rem;
    line-height: 1.5;
    list-style: none;
    counter-reset: line;
}

.text li {
    display: grid;
    grid-template-columns: 2.75rem minmax(0, 1fr);
    padding: 0.15rem 0.75rem 0.15rem 0;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    counter-increment: line;
}

.text li::before {
    content: counter(line);
    padding-inline-end: 0.75rem;
    color: var(--ink-faint);
    text-align: end;
}

.about {
    margin-top: 3rem;
}
</style>
