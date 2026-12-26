<script setup lang="ts">
import { computed } from 'vue'
import { useText } from '../../../i18n'
import FaIcon from '../FaIcon.vue'

// The resume editor in miniature: what you type on the left, the PDF it becomes on the right.
// An invented person; the page is drawn in HTML, not a rendered PDF.
const { t } = useText()
const resume = computed(() => t.value.pieces.resume)
</script>

<template>
    <div class="resume">
        <div class="editor" aria-hidden="true">
            <p class="tab">resume.md <FaIcon name="xmark" /></p>
            <div class="piece body">
                <pre><span class="h"># {{ resume.name }}</span>
{{ resume.contact }}

<span class="h">## {{ resume.experience }}</span>

<span class="h">### {{ resume.coordinator.title }}</span>
{{ resume.coordinator.company }} · {{ resume.coordinator.dates }}

- {{ resume.coordinator.newsletter }}
- {{ resume.coordinator.campaigns }}<span class="caret"></span></pre>
            </div>
        </div>
        <div class="page-wrap" role="figure" :aria-label="resume.label">
            <div class="page">
                <p class="name">{{ resume.name }}</p>
                <p class="contact">{{ resume.contact }}</p>
                <p class="section">{{ resume.experience }}</p>
                <p class="role">
                    <b>{{ resume.coordinator.title }}</b><span>{{ resume.coordinator.dates }}</span>
                </p>
                <p class="org">{{ resume.coordinator.company }}</p>
                <ul>
                    <li>{{ resume.coordinator.newsletter }}</li>
                    <li>{{ resume.coordinator.campaigns }}</li>
                </ul>
                <p class="role">
                    <b>{{ resume.assistant.title }}</b><span>{{ resume.assistant.dates }}</span>
                </p>
                <p class="org">{{ resume.assistant.company }}</p>
                <ul>
                    <li>{{ resume.assistant.calendar }}</li>
                    <li>{{ resume.assistant.following }}</li>
                </ul>
                <p class="section">{{ resume.education }}</p>
                <p class="role">
                    <b>{{ resume.degree.title }}</b><span>{{ resume.degree.dates }}</span>
                </p>
            </div>
            <p class="check"><FaIcon name="circle-check" /> {{ resume.pages }}</p>
        </div>
    </div>
</template>

<style scoped>
/* Stacked on a phone, the editor over the page it makes: side by side, each half was too
   narrow to read. */
.resume {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 1.25rem;
    align-items: start;
    font-family: var(--font-ui);
}

/* Side by side, the editor stretches to the page's height so the pair reads as one window. */
@media (min-width: 36rem) {
    .resume {
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
        gap: 0.9rem;
        align-items: stretch;
    }
}

.editor {
    display: flex;
    flex-direction: column;
}

/* A folder tab on the editor: rounded on top, and it covers the editor's top edge under it so the
   two read as one shape. Nothing behind it, so the page shows beside it. */
.tab {
    position: relative;
    z-index: 1;
    display: flex;
    align-self: flex-start;
    align-items: center;
    gap: 0.5rem;
    margin: 0 0 -1px;
    padding: 0.4rem 0.6rem calc(0.4rem + 1px) 0.8rem;
    border: 1px solid var(--line);
    border-bottom: 0;
    border-radius: var(--radius) var(--radius) 0 0;
    background: var(--card);
    color: var(--ink);
    font-size: 0.75rem;
}

/* The inward curve where the tab's right side meets the editor's top. It sits over the tab's right
   border, so that border bends into the curve, and over the editor's top line where they meet; the
   page shows inside the curve, the card fills outside it. */
.tab::after {
    --r: var(--radius);
    content: '';
    position: absolute;
    right: calc(-1 * var(--r));
    bottom: 0;
    width: var(--r);
    height: var(--r);
    background: radial-gradient(
        circle at 100% 0,
        transparent calc(var(--r) - 1.5px),
        var(--line) calc(var(--r) - 1px),
        var(--line) var(--r),
        var(--card) calc(var(--r) + 0.5px)
    );
}

.tab .fa {
    color: var(--ink-faint);
    font-size: 0.625rem;
}

/* Square where the tab joins it, as a folder is. */
.body {
    flex: 1;
    overflow: hidden;
    border-top-left-radius: 0;
    box-shadow: var(--shadow);
}

pre {
    margin: 0;
    padding: 0.7rem 0.8rem 0.9rem;
    overflow: hidden;
    font-family: var(--mono);
    font-size: 0.6875rem;
    line-height: 1.55;
    white-space: pre-wrap;
}

.h {
    color: var(--link);
    font-weight: 700;
}

.caret {
    display: inline-block;
    width: 1.5px;
    height: 1em;
    margin-left: 1px;
    background: var(--ink);
    vertical-align: text-bottom;
}

/* A few blinks, then it holds: anything that keeps blinking needs a way to stop it. */
@media (prefers-reduced-motion: no-preference) {
    .caret {
        animation: blink 1.1s steps(1) 4;
    }
}

@keyframes blink {
    50% {
        opacity: 0;
    }
}

.page-wrap {
    position: relative;
}

/* Paper stays white in dark mode, as a PDF preview does. */
.page {
    padding: 1rem 1rem 1.2rem;
    border-radius: 4px;
    background: #fff;
    color: #1c2422;
    /* A faint edge and glow on every side: the lift shadow falls below, so in light mode the white
       page's top met the white site with no edge. Dark mode needs neither. */
    box-shadow:
        0 0 0 1px light-dark(rgb(20 32 29 / 0.08), transparent),
        0 0 10px light-dark(rgb(20 32 29 / 0.08), transparent),
        var(--shadow-lift);
    font-family: Georgia, 'Times New Roman', serif;
    font-size: 0.5625rem;
    line-height: 1.45;
}

.page p {
    margin: 0;
}

.name {
    font-size: 1rem;
    font-weight: 700;
    letter-spacing: 0.01em;
}

.contact {
    color: #5c6663;
}

.section {
    margin-top: 0.6rem !important;
    padding-bottom: 0.1rem;
    border-bottom: 1px solid #007b67;
    color: #005546;
    font-size: 0.625rem;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
}

.role {
    display: flex;
    justify-content: space-between;
    gap: 0.5rem;
    margin-top: 0.35rem !important;
}

.role span,
.org {
    color: #5c6663;
}

.page ul {
    margin: 0.15rem 0 0;
    padding-inline-start: 0.9rem;
}

.check {
    position: absolute;
    right: -0.5rem;
    bottom: -0.7rem;
    display: flex;
    align-items: center;
    gap: 0.35rem;
    margin: 0;
    padding: 0.25rem 0.65rem;
    border: 1px solid var(--line);
    border-radius: 999px;
    background: var(--card);
    color: var(--link);
    box-shadow: var(--shadow);
    font-size: 0.75rem;
    font-weight: 650;
}
</style>
