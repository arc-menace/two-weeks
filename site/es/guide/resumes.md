---
title: Resumes and cover letters
description: Make a resume or cover letter for an application, write it in markdown, preview and check the PDF, export it, and keep your documents organized.
---

# Resumes and cover letters {#resumes-and-cover-letters}

The Resumes page is where you write resumes and cover letters, see them as PDFs and keep a set for
each application. You write in markdown, and the app turns it into a PDF as you type. This page
follows one document from creating it to uploading it.

Four more pages go deeper:

- [Resume markdown, styles and templates](/es/guide/resume-markdown): how a document is written, how
  to change its style, and how templates work.
- [Custom resume styles](/es/guide/resume-styling): editing the style file or writing your own, for
  layouts the Style form can't do.
- [Version history and sent copies](/es/guide/resume-history): older versions, deleted documents and
  what you sent.
- [AI chat on the Resumes page](/es/guide/resume-ai): asking an AI to edit a document or draft an
  answer.

## Create a resume or cover letter {#create-a-resume-or-cover-letter}

<!-- covers RES-28, RES-29, RES-30, RES-48, RES-49, RES-66 -->

A document usually starts from an application, so the resume you send to a job is kept with that
job.

1. On the "Documents" tab, find the application under "Applications".
2. Click its "Add" (+) button, or right-click it, and pick "New resume" or "New cover letter".
3. Pick the template to start from. To start from a document you made for another application
   instead, pick it under "Or copy another application's resume" (or "cover letter").
4. Click "Create".

The new document opens in a tab, already linked to the application. It is a copy, so editing it
never changes the template or any other document. A new cover letter has the application's company,
job title and today's date filled in.

The first time you open the page with an empty resume folder, the app writes starter templates for
a resume and a cover letter, with your name and contact details from your profile in the
[Journal](/es/guide/journal).

To make a document that belongs to no application, click the + on "Other documents" and pick "New
from template…". If you already have a file, such as a PDF you made elsewhere, you can attach it to
the application instead. See [Where a new document goes](#where-a-new-document-goes).

## Write and save {#write-and-save}

<!-- covers RES-9, RES-10, RES-12, RES-13, RES-36, RES-38, RES-40, RES-42, RES-44 -->

A document opens as markdown text.
[Resume markdown, styles and templates](/es/guide/resume-markdown) explains what to type. The tab's
header has three things that save typing:

- The formatting buttons wrap the selected text in bold, italic, a link and so on.
- The "Insert" menu adds ready-made pieces with placeholders to fill in: a section, a job or
  project entry, a skills line and a page break for a resume, and a greeting and a closing for a
  cover letter.
- "Insert my details", last in the "Insert" menu, fills your name, email, phone, location and links
  from your profile in the Journal.

If the document is linked to an application, click the briefcase button ("Job description") to open
that job's description beside it, so you can write against the listing.

Misspelled words are underlined in red. Put the cursor on one and open its quick fix (the
lightbulb, or Ctrl+. and Cmd+. on macOS) to pick a replacement or add the word to the dictionary.

Press Ctrl+S (Cmd+S on macOS) to save. Edits are not saved until you do, and a dot on the tab marks
unsaved changes. Closing the window can't save for you, so save first.

## Preview the PDF {#preview-the-pdf}

<!-- covers RES-14, RES-21, RES-24, RES-32 -->

Click the arrow button in a markdown tab's header ("Open PDF in a new tab") to open the document's
PDF beside it. The PDF updates after every edit, unsaved edits included, so you can watch a line
wrap or a page fill as you type.

Keep an eye on the checks button in the preview's header. It turns the warning color when the
document is longer than your page limit, which is 1 page unless you change it, or when another check
warns.

If rendering as you type gets in the way, click the "Render options" button (the three dots) in the
preview's header and turn off "Auto-render". The preview then reads "Out of date" until you click
the "Rerender" button beside it or save. [How the PDF is made](#how-the-pdf-is-made) covers failed
renders and missing fonts.

## Check a resume before you send it {#check-a-resume-before-you-send-it}

<!-- covers RES-141, RES-142 -->

Many employers run resumes through a parser before a person reads them. The checks read your PDF the
way a parser would and tell you what it would miss.

Once a document has rendered, a button in the preview's header shows how many checks passed, such
as "6/6", or "5/6" with a warning icon when one needs a look. Click it to open the list over the
PDF, fix what it names, and the checks run again on the next render. On a resume linked to an application, one check lists the skills from the listing that your
resume doesn't mention.

[What the checks look for](#what-the-checks-look-for) has the full list.

## Export the PDF {#export-the-pdf}

<!-- covers RES-121, RES-122 -->

When the document is ready, save it first. Then get a file you can upload in one of two ways:

- Click the "Save PDF as…" button (the download arrow) in the header of the document's PDF tab. The
  suggested file name is built from your name, the company and the kind, such as "Jane Doe - Acme -
  Resume.pdf".
- Drag the grip beside it straight into a browser's upload field or a folder, which skips the save
  dialog.

After you upload a document, [mark it as sent](/es/guide/resume-history#mark-a-document-as-sent) to
keep a record of that exact version.

## Answer application questions {#answer-application-questions}

<!-- covers RES-47, RES-48, RES-182, RES-183 -->

Application forms often ask questions of their own. An application's questions are listed under its
documents, so you can write the answers next to the resume. They are the same questions as on the
application's own page, and the two places stay in step.

To add one, pick "Add question" from the application's + button. Click a question to open it in a
tab with its text, an optional character limit and your answer. Unlike a document, an answer saves
on its own shortly after you stop typing. With AI features on, the AI can
[draft the answer](/es/guide/resume-ai#draft-answers-to-application-questions).

## Find and organize documents {#find-and-organize-documents}

<!-- covers RES-45, RES-46, RES-47, RES-50, RES-51, RES-53, RES-191, RES-193, RES-197..200 -->

The panel on the left has two tabs. "Documents" lists the current job search's applications, each
with the documents linked to it, and then "Other documents": everything in your resume folder that
no application links to. "Templates" lists the documents that new ones are copied from.

To narrow a long list, type in the search field, or use "Filter" to hide applications that have no
documents or that are closed. "Sort" changes the order. Its "Needs work" order puts the saved
applications that have no documents yet first, which shows you what to write next.

You can group applications and other documents into folders of your own with "New folder", then
drag things into them. Filing something in the panel never moves the file on disk.

Right-click a document to rename, unlink or delete it.
[What rename, unlink and delete do](#what-rename-unlink-and-delete-do) says what each touches.

Document tabs can be dragged side by side as on the
[Applications](/es/guide/applications#compare-applications-side-by-side) page, and your open tabs come
back the next time you open the page.

## How it works {#how-it-works}

The rules behind this page, for when you want to know why the app did what it did.

### Where your documents live {#where-your-documents-live}

<!-- covers RES-27, RES-155 -->

Each resume or cover letter is a folder of plain files in your resume folder, which is
`Documents/two weeks` unless you change it in [Settings](/es/guide/settings). You can open, sync or
back up those files with any other tool.

The first time you open the page with an empty resume folder, the app writes starter templates for
a resume and a cover letter, in two styles.

Settings can list more than one resume folder. Documents from every folder show on the page, and
everything the app creates goes in the one marked as primary.

### Where a new document goes {#where-a-new-document-goes}

<!-- covers RES-66, RES-67, RES-68, RES-120 -->

"Create" copies the source's whole folder, style and images included, to
`jobs/<Company> - <Job title>/<Name>/` in your resume folder, links the copy to the application and
opens it. The same dialog opens from an application's own page. See
[Application details](/es/guide/application-details).

To attach a file you already have, right-click the application and pick "Attach resume…" or "Attach
cover letter…". The app keeps its own copy of the file with the application. An attached PDF opens
in a read-only tab, and other files open in your computer's default app.

### What saving writes {#what-saving-writes}

<!-- covers RES-33, RES-34, RES-64, RES-65, RES-88 -->

The first save adds an `id` line to the settings block at the top of the file. The app uses it to
keep the document's links to applications when the folder is renamed or moved, so leave it as it
is.

### How the PDF is made {#how-the-pdf-is-made}

<!-- covers RES-14, RES-25, RES-162 -->

PDFs are made on your computer by pandoc and typst, two programs that come with the app. Nothing
goes online to render a document. "Auto-render" is on by default.

If a render fails, the preview shows "Render failed" with the reason and keeps the last good PDF.
When the error names a line, "Go to line" takes you to it in the markdown. A font that the document
names but that isn't available is not a failure: the PDF is made in the style's fallback font, and
a message above the preview names the missing font. See [Fonts](/es/guide/resume-markdown#fonts).

### What the checks look for {#what-the-checks-look-for}

<!-- covers RES-141..151, RES-218 -->

| Check | Warns when |
| --- | --- |
| Page count | The PDF has more pages than your limit. |
| File size | The PDF is larger than your size limit. |
| Readable text | The PDF has no text a parser can read, or has characters that can't be read as text, such as icons. |
| Placeholder text | Text from the starter template is still in the PDF, such as "Your Name" or "Company Name". |
| Contact details | A parser doesn't find your name, email or phone. |
| Sections | A parser doesn't find an experience or education section. |
| Entry dates | A job or school has no date a parser can find. |
| Date order | An entry sits above a newer one. Jobs and schools are compared separately, with "Present" as newest. |
| Listing skills | Skills on the linked application's listing aren't in the resume. The missing ones are listed. |
| Images and tables | The document has an image or a table. Parsers can't read text inside an image and often read a table out of order. |

A cover letter gets only Page count, File size, Readable text, Placeholder text, and Images and
tables. To turn a check off or change the page and size limits, go to "Resume checks" in
[Settings](/es/guide/settings).

### What an export holds {#what-an-export-holds}

<!-- covers RES-121, RES-122 -->

The preview's PDF is kept in the app's own data folder, not in your resume folder. "Save PDF as…"
and the drag handle both use the saved file, not your unsaved edits. "Save PDF as…" asks you to save
first. A drag can't stop to ask, so its handle reads "Drag saved PDF" when there are edits it leaves
out.

### What rename, unlink and delete do {#what-rename-unlink-and-delete-do}

<!-- covers RES-53, RES-55, RES-56, RES-199, RES-200 -->

- "Rename" renames the document's folder on disk. Its links to applications are kept.
- "Unlink" removes the document from that application and leaves the file alone.
- "Delete" sends the document's whole folder to your computer's trash and removes its link from
  every application. You can bring it back from the
  [version history](/es/guide/resume-history#restore-a-deleted-document), but not its links.

The folders you make with "New folder" exist only in the panel. Filing something never moves or
changes the file on disk, and deleting a folder deletes nothing that was in it. Folders under
"Applications" belong to the current job search.

### When another program changes your files {#when-another-program-changes-your-files}

<!-- covers RES-58, RES-60, RES-61, RES-62, RES-63, RES-93, RES-213 -->

Your documents are ordinary files, so a text editor, a sync client or your file manager can change
them while the app is open. The app notices within about a second. What happens to an open
document depends on what changed:

| What happened to the file | What the app does |
| --- | --- |
| Changed, and you have no unsaved edits | The tab takes the new text and the PDF re-renders. |
| Changed, and you have unsaved edits | Your edits stay, and a bar says the file was changed outside the app. "Compare" shows the two side by side. "Take theirs" replaces your text with the file's. "Keep mine" keeps yours, and your next save overwrites the file. |
| Renamed or moved within the folder | The document carries on under its new name, with its unsaved edits and its links to applications. |
| Deleted or moved out of the folder | The text stays in the tab and counts as unsaved. "Save" writes it back where it was. |

If you duplicate a document's folder in your file manager, the app gives the copy an `id` of its
own, and application links stay with the original.

A `.md` file you put in the resume folder yourself is listed under "Other documents" but doesn't
open or render yet. Click it and choose "Make document". The app moves it into a folder of its own
and gives it the Classic style.
