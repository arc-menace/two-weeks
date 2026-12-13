// Reuses the resume chat's state with the answer as the document, so the two chats behave alike.
import { effectScope, watch } from 'vue'
import type { QuestionChatEvent } from '../shared/questionChat'
import type { QuestionDraft } from './questionDraft'
import {
    createResumeChat,
    type ChatQuickAction,
    type ChatWording,
    type ResumeChatApi,
    type SavedChat,
} from './resumeChat'
import { t, type MessageKey } from '../i18n'

export type QuestionChatApi = Pick<
    Window['api'],
    'startQuestionChat' | 'sendQuestionChatMessage' | 'stopQuestionChat' | 'onQuestionChatEvent'
>

// Getters, so the text is read in the UI's language when the panel renders, not at import
export const QUESTION_CHAT_WORDING: ChatWording = {
    get intro() {
        return t('composables.questionChat.wording.intro')
    },
    get placeholder() {
        return t('composables.questionChat.wording.placeholder')
    },
    get undoTitle() {
        return t('composables.questionChat.wording.undoTitle')
    },
    get changedTitle() {
        return t('composables.questionChat.wording.changedTitle')
    },
    get editing() {
        return t('composables.questionChat.wording.editing')
    },
    get checking() {
        return t('composables.questionChat.wording.checking')
    },
    get edited() {
        return t('composables.questionChat.wording.edited')
    },
}

export const DRAFT_ANSWER: ChatQuickAction = {
    get label() {
        return t('composables.questionChat.draftAnswer.label')
    },
    // Sent to the model as the user's message, so it stays English like the resume chat's Tailor Resume
    message: 'Draft an answer to this question.',
}

export const ANSWER_SKIPPED: MessageKey = 'composables.questionChat.answerSkipped'

export function createQuestionChat(
    questionId: string,
    draft: QuestionDraft,
    options: { api?: QuestionChatApi; runLabel?: () => string; saved?: SavedChat } = {},
) {
    const api = options.api ?? window.api
    const fields = draft.fields
    const now = () => ({
        questionId,
        question: fields.value?.question ?? '',
        characterLimit: fields.value?.characterLimit ?? null,
    })

    // The resume chat's api shape, so its conversation state runs unchanged.
    const adapted: ResumeChatApi = {
        startResumeChat: (id, o) =>
            api.startQuestionChat(id, {
                message: o.message,
                text: o.text,
                undid: o.undid,
                history: o.history,
                ...now(),
            }),
        sendResumeChatMessage: (id, sent) =>
            api.sendQuestionChatMessage(id, {
                message: sent.message,
                text: sent.text,
                undid: sent.undid,
                question: now().question,
                characterLimit: now().characterLimit,
            }),
        stopResumeChat: (id) => api.stopQuestionChat(id),
        onResumeChatEvent: (listener) =>
            api.onQuestionChatEvent((event: QuestionChatEvent) => listener(event)),
    }

    const chat = createResumeChat({
        api: adapted,
        read: () => ({ path: '', text: fields.value?.answer ?? '', trackerId: null }),
        write: (text) => {
            if (fields.value) fields.value.answer = text
        },
        runLabel: options.runLabel,
        editsSkipped: ANSWER_SKIPPED,
        saved: options.saved,
    })

    const scope = effectScope(true)
    scope.run(() =>
        watch(
            () => fields.value?.answer,
            () => chat.bufferChanged(),
        ),
    )

    function dispose() {
        scope.stop()
        chat.dispose()
    }

    // The draft outlives the page with the chat (keptChats.ts), so the answer needs no holding.
    return {
        ...chat,
        detach: () => chat.detach({ keepBuffer: true }),
        attach: () => chat.attach(),
        dispose,
    }
}

export type QuestionChat = ReturnType<typeof createQuestionChat>
