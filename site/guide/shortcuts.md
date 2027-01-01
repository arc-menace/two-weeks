---
title: Keyboard shortcuts and undo
description: The default keyboard shortcuts, how to change them, and what undo and redo can reverse.
---

# Keyboard shortcuts and undo

Use this page to look up a key, change one that clashes with your habits, or find out whether a
mistake can be undone. Every shortcut has a default that you can change in Settings.

On this page, Mod means Ctrl on Windows and Linux, and Cmd on macOS.

## Look up a shortcut

<!-- covers KEY-1, KEY-3, KEY-6 -->

A shortcut runs only on its own page, and never while a dialog is open.

**Everywhere**

| Action | Windows and Linux | macOS |
| --- | --- | --- |
| Go back | Alt+Left | Cmd+[ |
| Go forward | Alt+Right | Cmd+] |
| Undo | Ctrl+Z | Cmd+Z |
| Redo | Ctrl+Shift+Z | Cmd+Shift+Z |

**Applications**

| Action | Windows and Linux | macOS |
| --- | --- | --- |
| Add application | Ctrl+N | Cmd+N |
| Search applications | Ctrl+F | Cmd+F |
| Save application | Ctrl+S | Cmd+S |
| Move timeline event earlier (with an event in the timeline focused) | Ctrl+Shift+Left | Cmd+Shift+Left |
| Move timeline event later (with an event in the timeline focused) | Ctrl+Shift+Right | Cmd+Shift+Right |

**Documents**

| Action | Windows and Linux | macOS |
| --- | --- | --- |
| Save document | Ctrl+S | Cmd+S |
| Bold | Ctrl+B | Cmd+B |
| Italic | Ctrl+I | Cmd+I |
| Insert link | Ctrl+K | Cmd+K |

**Tabs, on both the Applications page and the Documents page**

| Action | Windows and Linux | macOS |
| --- | --- | --- |
| Close tab | Ctrl+W | Cmd+W |
| Next tab | Ctrl+PageDown | Ctrl+PageDown |
| Previous tab | Ctrl+PageUp | Ctrl+PageUp |
| Previously used tab in group | Ctrl+Tab | Ctrl+Tab |
| Least recently used tab in group | Ctrl+Shift+Tab | Ctrl+Shift+Tab |
| Move tab left | Ctrl+Shift+PageUp | Ctrl+Shift+PageUp |
| Move tab right | Ctrl+Shift+PageDown | Ctrl+Shift+PageDown |
| Go to tab 1 to 9 | Alt+1 to Alt+9 | Ctrl+1 to Ctrl+9 |
| Go to last tab | Alt+0 | Ctrl+0 |
| Focus pane 1 to 3 | Ctrl+1 to Ctrl+3 | Cmd+1 to Cmd+3 |

## Move between tabs from the keyboard

<!-- covers KEY-1, KEY-3 -->

With several applications or documents open, the tab keys save reaching for the mouse.

To flip back to the tab you were just on, hold Ctrl and press Tab. Keep Ctrl held and press Tab
again to go one tab further back each time, most recently used first. Releasing the modifier keys
ends the walk. Ctrl+Shift+Tab walks the other way.

To step through tabs in the order they sit on screen, use "Next tab" and "Previous tab". They move
across groups and panes and wrap around at the ends. "Go to tab" and "Go to last tab" act on the
focused group.

## Change a shortcut

<!-- covers SET-15..18, KEY-5 -->

If a default key clashes with another program, or you are used to a different one, map your own.

1. Open the "Keyboard shortcuts" group in [Settings](/guide/settings).
2. Click "Map" on the action.
3. Press the new combination, then click "Save".

"Reset" returns one action to its default, and "Reset all" returns every action.

If the key you press is already used by an action it conflicts with, the dialog warns you. Saving
anyway leaves that other action "Unassigned", so give it a new key too.
[Which keys can be mapped](#which-keys-can-be-mapped) lists what is refused.

## Undo and redo

<!-- covers UNDO-1, UNDO-6, UNDO-7 -->

Deleted the wrong application, or closed a tab you needed? Press Mod+Z to undo the last change on
the current page, and Mod+Shift+Z to redo it. Undoing a delete brings back everything the delete
removed with it.

Each press shows a small icon for a moment. If the icon is grey and shakes, the change can no
longer be reversed, because the item is gone or has changed since. That change is dropped from the
history.

Inside a text field, Mod+Z is the field's own undo and reverses your typing.

Undo covers creating and deleting things. It does not cover edits you saved with a form's "Save"
button. [What you can undo](#what-you-can-undo) and [What you can't undo](#what-you-can-t-undo) have
the full lists.

## How it works

### When a shortcut runs

<!-- covers KEY-1, KEY-3, KEY-6 -->

Go back, Go forward, Undo, Redo and Add application wait while you are typing in a text field. The
rest run anyway.

Letters, digits and punctuation are read by their physical key, so Shift and the macOS Option key
don't change which shortcut a key triggers.

### Which keys can be mapped

<!-- covers SET-15..18, KEY-5, KEY-6 -->

Some keys are refused:

- A combination needs Ctrl, Cmd or Alt, unless the key is a function key (F1, F2 and so on). Shift
  alone is not enough.
- The combinations for copy, paste, cut, undo, redo and select all are kept for editing.

Two actions on different pages can share a key, which is why "Save application" and "Save document"
are both Mod+S. An action under "Everywhere" or under "Tabs (applications and resumes)" can't share
its key with any other action.

When a new version of two weeks changes a default key, you get the new default unless you remapped
that action yourself.

### How the undo history is kept

<!-- covers UNDO-1, UNDO-6 -->

Each page has its own history, and the Applications page has one history per job search. History
lasts until you quit the app.

A change that the app makes in several parts is one undo. Adding an application together with a new
company is one undo, and so is closing several tabs at once.

### What you can undo

<!-- covers UNDO-2, UNDO-4, UNDO-5, UNDO-8, UNDO-9, SET-28 -->

- Creating or deleting an application, a timeline event, a pro or con, a company, a work experience,
  a highlight, a contact or a reference.
- Deleting a job search, a status or an automatic pro and con rule in Settings, and "Reset to
  defaults" on the status list.
- Closing, pinning and unpinning tabs.
- Creating, moving or deleting a folder in the Documents panel on the Documents page, and dragging
  something into one.
- Removing pay from a listing or from an event.

A deleted job search returns with its applications, and a deleted status or rule returns to its old
place in the list.

### What you can't undo

<!-- covers UNDO-3, BG-7 -->

- Edits saved with a form's "Save" button. The exceptions are saving a new contact and removing pay,
  which can be undone.
- Changes in Settings, other than the ones listed above.
- A company or contact created from a picker inside another form.
- The automatic pin a tab gets when you edit it.

When the app starts, anything deleted more than 30 days ago is removed for good, along with what
its delete removed with it.
