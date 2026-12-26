---
title: AI chat on the Resumes page
description: Ask an AI to tailor a resume to a job, build one from your journal, edit a document or draft an answer to an application question, then review what it did.
---

# AI chat on the Resumes page {#ai-chat-on-the-resumes-page}

With AI features on, each document and each application question on the Resumes page has a chat.
You ask for a change, and the AI proposes edits to the document for you to accept or reject.

The chat uses the AI tool you set up. Choosing and installing one is on [AI setup](/fr/guide/ai).

## Tailor a resume to a job {#tailor-a-resume-to-a-job}

<!-- covers RES-166, RES-169, RES-173, RES-176, RES-361 -->

The most common use is fitting a resume to one listing. Start from a resume that is linked to an
application, so the AI has the job's listing to work from.

1. Open the resume and click the wand button ("AI chat") in its markdown tab's header. The chat
   opens under the editor.
2. Click "Tailor Resume". It starts a new conversation with "Tailor my resume to this job".
3. Wait while it works. It edits the resume, shortens it if it runs over your page limit, then checks
   its claims against your journal.
4. Go through the proposed edits and accept the ones you want. See
   [Review the edits](#review-the-edits).
5. Read the "Claim check" card under the conversation and fix anything it flagged. See
   [Check claims against your journal](#check-claims-against-your-journal).

The AI draws on your [journal](/fr/guide/journal) as well as the document, so it can bring in a
highlight the resume left out. That is the reason to keep the journal detailed.
[What the AI is given](#what-the-ai-is-given) has the full list.

## Build a new resume from your journal {#build-a-new-resume-from-your-journal}

<!-- covers RES-235..237, RES-350 -->

The AI can also write a resume from your journal instead of editing one you have.

1. Click the + on "Other documents", or open an application's actions menu, and pick "New resume with
   AI…".
2. Pick a template or another resume to start from, then set the target role and the page limit.
3. Under "Job description", pick an application or paste a listing. "None" works too.
4. Untick any experience you want left out, and click "Build".

The app makes the document and the AI fills it in, straight into the editor. Read it over, then save
it to keep it, or click "Discard" to delete the document.

## Ask for any other change {#ask-for-any-other-change}

<!-- covers RES-166, RES-171, RES-174, RES-176 -->

You can also type a request of your own, or a question about the document, and press Enter. "Cut
this to one page" and "Is my summary too long?" both work.

While the AI replies, the editor is read-only. "Stop" ends the reply and keeps what it had written so
far. If a reply finishes while you are in another window, a dot on the
document's tab tells you.

The AI can also edit the document's style. A style edit waits for your review in the document's Style
tab, and the PDF shows the new style once you accept it.

## Review the edits {#review-the-edits}

<!-- covers RES-171, RES-172, RES-351..356, RES-371 -->

When a reply ends, its edits show in place of the editor as a diff: removed lines in red, added lines
in green. The PDF preview shows how the document would look with them in.

- "Accept" puts one edit in the document and saves it.
- "Reject" leaves that part as it was.
- "Accept all" and "Reject all" cover everything the reply changed, the style included.

You can also send another message while edits wait, and the AI refines them. To take back an edit you
accepted, use the editor's own undo (Ctrl+Z, Cmd+Z on macOS), then save.

If you would rather have edits go straight into the editor, click the gear button ("AI chat
settings") and turn off "Review the AI's edits before they change the document". The edits then arrive
unsaved, like your own typing, and "Undo changes" under a reply puts the document back as it was
before that reply. That button works only while nothing has changed since.

The app also checks the AI's work for you, and has it fix what it broke. See
[How edits are checked](#how-edits-are-checked).

## Check claims against your journal {#check-claims-against-your-journal}

<!-- covers RES-227..231 -->

An AI can overstate what you did. The claim check compares the document with your journal and your
master resume, and lists each claim they don't back up. It runs at the end of "Tailor Resume", and
"Check claims" in the chat's header runs it on any resume or cover letter.

Each claim it lists reads "Not in your journal" or "Says more than your journal", with the reason.
Correct the ones that are wrong. When a claim is true and the journal is only missing the detail, the
card may ask you a question. Answer it, click "Send answers", and it proposes journal changes for you
to review and save.

The check is done by an AI too, so read the resume yourself before you send it.

## Draft answers to application questions {#draft-answers-to-application-questions}

<!-- covers RES-184, RES-185, RES-187 -->

A [question tab](/fr/guide/resumes#answer-application-questions) has the same chat, with the same
model settings. Click "Draft answer" to start a new conversation with "Draft an answer to this
question." You can also type your own request, such as a change to the answer you have.

The AI writes the whole answer into the "Answer" box, and the answer saves on its own as it does
when you type. "Undo changes" under the reply puts back the answer you had before, as long as you
haven't changed it since.

## Pick a model and manage conversations {#pick-a-model-and-manage-conversations}

<!-- covers RES-168, RES-173, RES-212 -->

The gear button ("AI chat settings") picks the model and how much thinking it does. A new pick
applies from your next message.

Each document has its own conversation, and it is still there when you come back to the document.
When a conversation has drifted, click "New chat" to start over. The document stays as it is.

## How it works {#how-it-works}

The rules behind this page, for when you want to know why the app did what it did.

### What the AI is given {#what-the-ai-is-given}

<!-- covers RES-169, RES-177, RES-178, RES-186, RES-227, RES-236, RES-238 -->

Your first message on a document starts a session, and the AI is sent:

- the document's text as it is in the editor, unsaved edits included
- the document's style file
- your journal
- your default resume template, as your master resume
- the job listing, when the document is linked to an application
- the resume checks you have on in [Settings](/fr/guide/settings): the page limit, the file size
  limit and, with "Images and tables" on, an instruction to lay things out without a table

With Claude Code as your provider, the AI can also read the other documents in the same resume folder.
It changes only the one you have open.

"Check claims" sends the document, your journal and your master resume. "New resume with AI…" sends
only the work experiences you left ticked from your journal's jobs.

Edits you make between messages reach the AI with your next message, so it always works from the
document as it is then.

For a question the AI is sent the question, its character limit, your answer so far, the
application's job listing, what the app knows about the company (and the agency that listed the
job, if any) and your journal.

The AI runs as a tool on your computer, signed in with your own account. Everything in these lists
goes through that tool to the provider you chose, and two weeks never receives a copy. See
[Privacy](/privacy).

### How edits are checked {#how-edits-are-checked}

<!-- covers RES-177, RES-178, RES-179, RES-188 -->

After a reply that made edits, the app renders the result and checks it. If the edits broke the
render, took the PDF over your page or size limit, added a table while the "Images and tables"
check is on, or repeated a heading, the app tells the AI, which gets up to two tries to fix it.
Problems that are left show in red as "The edits left problems."

An answer over a question's character limit is sent back to the AI to shorten, up to twice. If it is
still over, the chat says by how many characters.

### When edits are not made {#when-edits-are-not-made}

<!-- covers RES-181 -->

"Some edits could not be applied." means the AI pointed at text the app couldn't find in the
document. The edits that did apply stay. "The AI lost track, so
its reply was dropped" means the reply didn't follow the app's instructions. Send another message to carry on.

### What a conversation keeps {#what-a-conversation-keeps}

<!-- covers RES-168, RES-173, RES-212 -->

A document's conversation is kept when you close the chat, close the tab or restart the app, and
your next message carries it on. Renaming or moving the document keeps it. "Tailor Resume" and
"Draft answer" start over before they send their message, as "New chat" does.

The model and thinking level are the Resumes chat's own settings, separate from the Journal
interview's.
