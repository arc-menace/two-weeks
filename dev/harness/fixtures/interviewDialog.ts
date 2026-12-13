// The work experience interview dialog on a saved job, with a faked main. Start
// interview plays a canned opening: the draft arrives, the AI asks, then
// updates two entries (highlighted). Each answer gets one more canned question,
// edits come back as they were sent, and each reply reports made-up token
// counts. ?new=1 shows a new job's interview.
import { defineComponent, h, ref } from 'vue'

import InterviewDialog from '../../../src/components/journal/InterviewDialog.vue'
import { useInterview } from '../../../src/composables/interview'
import type {
    InterviewEdit,
    InterviewEvent,
    InterviewEventBody,
    InterviewWorkingCopy,
    InterviewWorkingEntry,
} from '../../../src/shared/ai'
import { useDeviceSettingsStore } from '../../../src/store/deviceSettings'

const isNew = new URLSearchParams(location.search).has('new')

const entry = (ref: string, extra: Partial<InterviewWorkingEntry>): InterviewWorkingEntry => ({
    ref,
    type: 'project',
    title: ref,
    startMonth: null,
    endMonth: null,
    description: null,
    keyMetrics: [],
    tags: [],
    ...extra,
})

let copy: InterviewWorkingCopy = {
    subject: {
        title: 'Software Engineer II',
        companyName: 'Riverbend Logistics',
        startMonth: '2021-06',
        endMonth: '2024-09',
        current: false,
        description:
            'Built route planning tools for the dispatch team.\n\n- Team of 4 to 8 engineers, settled at 5–6\n- Reported to the engineering manager',
        tags: ['TypeScript', 'Node.js', 'PostgreSQL', 'React'],
    },
    entries: isNew
        ? []
        : [
              entry('entry-1', {
                  id: 'a',
                  title: 'Batch route import',
                  startMonth: '2022-03',
                  description: 'Spreadsheet-driven bulk route edits with stop dependencies.',
                  keyMetrics: [{ value: '~70%', label: 'faster for large imports' }],
                  tags: ['Excel'],
              }),
              entry('entry-2', {
                  id: 'b',
                  title: 'Dispatch board rewrite',
                  startMonth: '2022-09',
                  description: 'Moved the dispatch board to React, keeping the legacy map widget.',
              }),
              entry('entry-3', { id: 'c', type: 'accomplishment', title: 'Node 16 to 20 upgrade' }),
          ],
}

let listener: ((event: InterviewEvent) => void) | null = null
let session = ''
const later = (ms: number, body: InterviewEventBody) =>
    setTimeout(() => listener?.({ ...body, sessionId: session }), ms)

const total = { inputTokens: 0, outputTokens: 0 }

/** Thinks for a second and a half first, so the spinner shows. */
function cannedTurn(start: number, question: string, changed: string[]) {
    start += 1500
    later(start, { type: 'text', text: question })
    if (changed.length) {
        later(start + 300, { type: 'updating' })
        later(start + 900, { type: 'workingCopy', workingCopy: copy, changed })
    }
    const usage = { inputTokens: 14_200 + total.inputTokens / 10, outputTokens: 640 }
    total.inputTokens += usage.inputTokens
    total.outputTokens += usage.outputTokens
    later(start + 1000, { type: 'usage', usage: { ...total } })
    later(start + 1000, { type: 'turnEnd', usage })
}

Object.assign(window, {
    api: {
        onInterviewEvent: (fn: (event: InterviewEvent) => void) => {
            listener = fn
            return () => (listener = null)
        },
        startInterview: (id: string) => {
            session = id
            later(0, { type: 'workingCopy', workingCopy: copy, changed: [] })
            if (!isNew) {
                copy = {
                    ...copy,
                    entries: copy.entries.map((e) =>
                        e.ref === 'entry-1'
                            ? { ...e, tags: ['Excel', 'TypeScript'], updated: true }
                            : e.ref === 'entry-3'
                              ? { ...e, removal: { reason: 'Merged into entry-2' } }
                              : e,
                    ),
                }
            }
            cannedTurn(
                400,
                "Hi Jane. Let's tighten up your Riverbend Logistics role. How big was the team you worked on?",
                isNew ? [] : ['entry-1', 'entry-3'],
            )
            return Promise.resolve()
        },
        sendInterviewMessage: () => {
            cannedTurn(400, 'Got it. What did Batch route import replace?', [])
            return Promise.resolve()
        },
        editInterview: (_id: string, edit: InterviewEdit) => {
            if (edit.op === 'set') copy = { ...copy, subject: edit.fields }
            if (edit.op === 'update') {
                copy = {
                    ...copy,
                    entries: copy.entries.map((e) =>
                        e.ref === edit.ref ? { ...e, ...edit.fields } : e,
                    ),
                }
            }
            return Promise.resolve({ workingCopy: copy, note: 'You edited the draft' })
        },
        stopInterview: () => Promise.resolve(),
        listAiProviders: () => Promise.resolve([]),
        updateDeviceSettings: (settings: unknown) => Promise.resolve(settings),
    },
})

export default defineComponent({
    setup() {
        useDeviceSettingsStore().aiProviders = [
            {
                id: 'claude',
                label: 'Claude Code',
                installUrl: '',
                installed: true,
                version: '2.0.0',
                signedIn: true,
                canSignIn: true,
                capabilities: {
                    effort: true,
                    webTools: true,
                    webToolsOnly: true,
                    folderTools: true,
                    toolFreeRun: true,
                    maxContextTokens: 200_000,
                },
                models: [{ id: 'sonnet', label: 'Sonnet', supportsEffort: true }],
                modelsError: null,
                defaultModel: 'sonnet',
                smallModel: 'haiku',
                writingModel: 'sonnet',
            },
        ]
        const interview = useInterview()
        const open = ref(false)
        return () =>
            h('div', [
                h('button', { onClick: () => (open.value = true) }, 'Open dialog'),
                h(InterviewDialog, {
                    modelValue: open.value,
                    'onUpdate:modelValue': (v: boolean) => (open.value = v),
                    interview,
                    target: { kind: 'job', id: isNew ? null : 'job-1' },
                    ...(isNew && { draft: copy.subject! }),
                }),
            ])
    },
})
