---
title: Version history and sent copies
description: Go back to an earlier version of a resume or cover letter, bring back a deleted document, and record the exact version you sent with an application.
---

# Version history and sent copies {#version-history-and-sent-copies}

Every change to your resume folder is kept in a version history, with nothing for you to do. Come
here when an edit went wrong, when you deleted something you needed, or when you want to see exactly
what an employer received.

## See and restore an earlier version {#see-and-restore-an-earlier-version}

<!-- covers RES-106, RES-107, RES-108 -->

Say you cut a section last week and now want it back.

1. Open the document's history with "Version history" in its right-click menu, or the clock button
   in its markdown tab's header.
2. Pick a version. "Changes" compares it with the document as it is now, and "PDF" shows it
   rendered with the style it had at the time. Versions from before a rename are listed too.
3. Click "Restore this version" and confirm.

The document's text and style go back to that version. Restoring is safe to try: the version it
replaces stays in the history, and the restore is added as a new version, so you can go back again.
Unsaved edits are replaced, so save first if you want them in the history.

## Restore a deleted document {#restore-a-deleted-document}

<!-- covers RES-109, RES-156 -->

A deleted document can be brought back from the history too.

1. Click the "Restore a deleted document…" button (a clock icon) at the top of the Documents panel.
   It lists deleted documents from every resume folder, newest first.
2. Click "Restore" on the one you want.
3. Link the document to its application again, since links to applications aren't restored.

The whole folder comes back at its old path, as it was when deleted.
[What a restore writes](#what-a-restore-writes) has the limits.

## Mark a document as sent {#mark-a-document-as-sent}

<!-- covers RES-123, RES-124 -->

When you have submitted a resume or cover letter, mark it as sent. The app records which version
went out and the date, so you can later see exactly what that employer received. That is useful
before an interview, when the resume has moved on since. You can keep editing the document, and the
sent copy does not change.

To mark one, open the application in the Documents panel on the Resumes page, right-click the
document or attached file under it and pick "Mark as sent". The app asks you to save first if there
are unsaved edits. You can do the same from the application itself. See
[Application details](/fr/guide/application-details).

Once a document is marked, the same menu has:

- "Open sent version", which opens a read-only PDF of the version that was sent.
- "Mark as sent again", which replaces the record with today's version and date. Use it when you
  send an updated copy.
- "Clear sent", which removes the record.

## How it works {#how-it-works}

The rules behind this page, for when you want to know why the app did what it did.

### When a version is recorded {#when-a-version-is-recorded}

<!-- covers BG-6, RES-92 -->

The app records a new version on its own: about 2 minutes after your last save, when a document's
tabs close, and when you quit. Changes another program makes to your files are picked up within 5
minutes, or at the next launch if the app was closed. Every file in a document's folder is tracked,
its style and images included. Rendered PDFs are not, and neither are edits you never saved.

### Where the history is kept {#where-the-history-is-kept}

<!-- covers BG-6, RES-92 -->

Nothing is written into your resume folder. The history lives in the app's data folder, one per
resume folder, so a sync client never sees it. That also means a backup of the resume folder holds
your documents but not their history.

If a history is damaged and can't be read, the app starts a new one and says so on the Resumes
page. Your files are untouched. Only the older versions are gone.

### What a restore writes {#what-a-restore-writes}

<!-- covers RES-108, RES-109, RES-156 -->

Restoring a version writes that version's text and style over the document's and keeps the other
files in its folder.

The list of deleted documents reaches back 500 history entries, so a document deleted long ago may
not be on it. If something else now has the deleted document's name, the restore is refused.

### What a sent copy is {#what-a-sent-copy-is}

<!-- covers RES-123, RES-124 -->

The sent copy is the saved file as it was when you marked it. An attached file has no "Open sent
version", since it never changes.
