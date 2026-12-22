---
title: AI chat on the Resumes page
description: Ask an AI to tailor a resume to a job, edit a document in place or draft an answer to an application question, then review and undo what it did.
---

# AI chat on the Resumes page

With AI features on, each document and each application question on the Resumes page has a chat.
You ask for a change, and the AI edits the text in the editor, where you can keep it, change it or
undo it. Nothing it writes into a document is saved until you save.

The chat uses the AI tool you set up. Choosing and installing one is on [AI setup](/guide/ai).

## Tailor a resume to a job

<!-- covers RES-166, RES-169, RES-173 -->

The most common use is fitting a resume to one listing. Start from a resume that is linked to an
application, so the AI has the job's listing to work from.

1. Open the resume and click the wand button ("AI chat") in its markdown tab's header. The chat
   opens under the editor.
2. Click "Tailor Resume". It starts a new conversation with "Tailor my resume to this job".
3. Watch the edits arrive in the editor, then read them over.
4. Ask for changes in the chat, or edit the text yourself.
5. Save when you are happy with it.

The AI draws on your [journal](/guide/journal) as well as the document, so it can bring in a
highlight the resume left out. That is the reason to keep the journal detailed.
[What the AI is given](#what-the-ai-is-given) has the full list.

## Ask for any other change

<!-- covers RES-166, RES-171, RES-174, RES-176 -->

You can also type a request of your own, or a question about the document, and press Enter. "Cut
this to one page" and "Is my summary too long?" both work.

While the AI replies, the editor is read-only. "Stop" ends the reply and keeps its text and any
edits it had already made. If a reply finishes while you are in another window, a dot on the
document's tab tells you.

The AI can also edit the document's style. A style edit lands in the document's Style tab, unsaved,
and the PDF shows the new style once you save it.

## Review and undo the edits

<!-- covers RES-171, RES-179, RES-181 -->

The AI's edits change the text in the editor as each one arrives, and the reply shows "Edited the
document". They are unsaved, like your own typing, so read them over before you save.

If you don't like a reply's edits, click "Undo changes" under it. That puts the document, and the
style if the reply changed it, back as it was before that reply. The button works only while nothing
has changed since. After you have edited the document yourself, use the editor's own undo (Ctrl+Z,
Cmd+Z on macOS).

The app also checks the AI's work for you, and has it fix what it broke. See
[How edits are checked](#how-edits-are-checked).

## Draft answers to application questions

<!-- covers RES-184, RES-185, RES-187 -->

A [question tab](/guide/resumes#answer-application-questions) has the same chat, with the same
model settings. Click "Draft answer" to start a new conversation with "Draft an answer to this
question." You can also type your own request, such as a change to the answer you have.

The AI writes the whole answer into the "Answer" box, and the answer saves on its own as it does
when you type. "Undo changes" under the reply puts back the answer you had before, as long as you
haven't changed it since.

## Pick a model and manage conversations

<!-- covers RES-168, RES-173, RES-212 -->

The gear button ("AI chat settings") picks the model and how much thinking it does. A new pick
applies from your next message.

Each document has its own conversation, and it is still there when you come back to the document.
When a conversation has drifted, click "New chat" to start over. The document stays as it is.

## How it works

The rules behind this page, for when you want to know why the app did what it did.

### What the AI is given

<!-- covers RES-169, RES-172, RES-177, RES-178, RES-186 -->

Your first message on a document starts a session, and the AI is sent:

- the document's text as it is in the editor, unsaved edits included
- the document's style file
- your journal
- your default resume template, as your master resume
- the job listing, when the document is linked to an application
- the resume checks you have on in [Settings](/guide/settings): the page limit, the file size
  limit and, with "Images and tables" on, an instruction to lay things out without a table

Edits you make between messages reach the AI with your next message, so it always works from the
document as it is then.

For a question the AI is sent the question, its character limit, your answer so far, the
application's job listing, what the app knows about the company (and the agency that listed the
job, if any) and your journal.

The AI runs as a tool on your computer, signed in with your own account. Everything in these lists
goes through that tool to the provider you chose, and two weeks never receives a copy. See
[Privacy](/privacy).

### How edits are checked

<!-- covers RES-177, RES-178, RES-179, RES-188 -->

After a reply that made edits, the app renders the result and checks it. If the edits broke the
render, took the PDF over your page or size limit, added a table while the "Images and tables"
check is on, or repeated a heading, the app tells the AI, which gets up to two tries to fix it.
Problems that are left show in red as "The edits left problems."

An answer over a question's character limit is sent back to the AI to shorten, up to twice. If it is
still over, the chat says by how many characters.

### When edits are not made

<!-- covers RES-181 -->

"Some edits could not be applied." means the AI pointed at text the app couldn't find in the
document. The edits that did apply stay. "The AI lost track, so
its reply was dropped" means the reply didn't follow the app's instructions. Send another message to carry on.

### What a conversation keeps

<!-- covers RES-168, RES-173, RES-212 -->

A document's conversation is kept when you close the chat, close the tab or restart the app, and
your next message carries it on. Renaming or moving the document keeps it. "Tailor Resume" and
"Draft answer" start over before they send their message, as "New chat" does.

The model and thinking level are the Resumes chat's own settings, separate from the Journal
interview's.
