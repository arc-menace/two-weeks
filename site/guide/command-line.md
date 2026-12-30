---
title: Command line
description: Use the two-weeks command in a terminal to list, add and update applications, work with your journal and resumes, undo deletes, and script your job search.
---

# Command line

two weeks comes with a command, `two-weeks`, that does in a terminal most of what the window does:
list and add applications, record interviews and offers, edit your journal, write and export
resumes, and change settings. It is for people who like a terminal, and for scripts. This page
gets the command working, then goes through the tasks it is most useful for. To let an AI agent
use it for you, see [AI agents (MCP)](/guide/mcp).

## Turn the command on

<!-- covers SET-120, SET-121, CLI-201..203 -->

The command comes with the installed app. How it gets into your terminal depends on your system.

On Windows, installing the app turns it on. Open a new terminal and it is there.

On macOS, open [Settings](/guide/settings) and turn on "Use two-weeks in a terminal" in the
"Command line" group. macOS asks for your Mac password, because the command is put in a system
folder. The app has to be in your Applications folder first.

On Linux, the deb or rpm package installs the command along with the app.

After turning it on, open a new terminal. A terminal that was already open doesn't see the
command. Then check that it works:

```sh
two-weeks status
```

It prints whether the app is running. "Not running." is fine: the command starts the app by itself
when it needs it.

On Windows and macOS, "Short name" in the same group gives the command a second, shorter name. It starts as `tw`, so
`tw apps list` is the same as `two-weeks apps list`. A name that another program on your computer
already uses is left alone.

## Run your first commands

<!-- covers CLI-1, CLI-6, CLI-16 -->

List the applications in your current job search:

```sh
two-weeks apps list
```

The app doesn't need to be open. If it is closed, the command starts it in the background with no
window, says so, and prints your list.

Every command is listed with its options by:

```sh
two-weeks --help
```

That list is long. Add `--help` after a group or a command to see just that part, as in
`two-weeks apps --help` or `two-weeks apps add --help`.

## Add and update applications

<!-- covers CLI-8, CLI-9, CLI-13, CLI-19 -->

To save a job from its link, as "Add application" does in the window:

```sh
two-weeks apps add --url https://example.com/jobs/123
```

The app reads the page for the title, company and other details. When you have no link, or the
page can't be read, give the details yourself. `--applied` records that you applied as well:

```sh
two-weeks apps add --title "Staff Nurse" --company "Riverbend Health" --applied
```

Each command that adds or lists something prints an id, such as `3f9a2c1e`. You point later
commands at an application with its id, and the first 4 characters are enough when no other id
starts with them.

To record what happened next, add a step to the application's timeline. The step is named for one
of your statuses in Settings:

```sh
two-weeks apps step 3f9a Interview --date 2026-03-12 --time 14:00
```

`two-weeks apps show 3f9a` prints the application with its timeline. `apps edit` changes its
details, `apps pay` sets the pay, and `apps favorite` stars it.

## Look things up

<!-- covers CLI-6, CLI-7 -->

Most groups have a `list` and a `show`. A few that are useful day to day:

```sh
two-weeks apps list --status Interview
two-weeks companies show "Riverbend Health"
two-weeks contacts list
two-weeks journal jobs list
```

`apps list` takes `--status` more than once, `--favorites` for starred applications only, and
`--all` for every job search at once.

## Work with resumes

<!-- covers CLI-181, CLI-183, CLI-186, CLI-187 -->

Your resumes and cover letters are files in your resume folder, and the `docs` commands name each
one by its path in that folder. `docs list` prints the paths:

```sh
two-weeks docs list
two-weeks docs show "Riverbend Health/Resume"
two-weeks docs render "Riverbend Health/Resume" --out resume.pdf
```

`docs show` prints a document's markdown, and `docs render` writes its PDF, as "Save PDF as…" does
in the window. `docs check` runs the [resume checks](/guide/resumes#check-a-resume-before-you-send-it)
on it. `docs write` replaces a document's markdown with the contents of a file, which is how a
script or another editor saves into the app.

## Undo a delete

<!-- covers CLI-31, CLI-168, CLI-172 -->

Undo in the window (Ctrl+Z, or Cmd+Z on macOS) doesn't cover what the command line deletes. Each
delete prints its own undo instead, a line that starts with "Undo with:". Run the command on that
line to bring back what was deleted.

If you no longer have the line, list what can still be brought back, each with its command:

```sh
two-weeks trash list
```

A delete can be undone for 30 days. A delete that takes other things with it, such as an
application with its timeline, only runs when you add `--yes`.

Resumes and cover letters come back another way. `docs delete` prints a `docs restore` command, and
`two-weeks docs deleted` lists the deleted ones, which `trash list` leaves out. Restoring brings back the
last saved version, but doesn't put it back on its applications.

## Use it in scripts

<!-- covers CLI-16 -->

Add `--json` to any command to get its answer as JSON instead of text:

```sh
two-weeks apps list --json
```

The answer is one object. `ok` is true or false. When true, `data` holds the result. When false,
`error` holds a `kind` and a `message`. A script can also go by the exit code, listed under
[Exit codes](#exit-codes). Only the answer is printed on standard output. Notes, such as the one
about starting the app, go to standard error, so piping the output to another program is safe.

## How it works

### The command and the app

<!-- covers CLI-1, CLI-2, CLI-4, CLI-5, CLI-14, CLI-15 -->

The command never reads your data itself. It asks the app, so a change from the command line goes
through the same checks as one made in the window, and an open window shows it right away.

When the app isn't running, the command starts it with no window. An app started that way quits by
itself after 15 minutes without a command. These commands manage it:

| Command | What it does |
| :- | :- |
| `two-weeks status` | Says whether the app is running. It never starts it. |
| `two-weeks open` | Opens the window, starting the app if needed. |
| `two-weeks quit` | Quits the app. |

Adding `--ui` to any other command opens the window after the command has run.

### Ids and names

<!-- covers CLI-13 -->

Lists show the first 8 characters of each id. A command takes the whole id or any start of it that is 4
characters or more and matches only one thing. Companies, contacts, job searches and statuses can also be
given by name, in quotes when the name has a space. Linking a contact, with `apps contacts` or `journal refs`,
takes the contact's id only.

On a command that edits, an option you leave out leaves that field alone, and an option with an empty value,
such as `--location ""`, clears it. A field that must have a value, such as the job title, can't be cleared.

### Command groups

| Group | What it works with |
| :- | :- |
| `apps`, `steps` | Applications, their timelines, pay, contacts, pros and cons, questions and documents |
| `searches` | Job searches |
| `companies`, `contacts` | Companies, their offices, and people |
| `journal` | Your profile, jobs, highlights, education, certifications, awards, skills and references |
| `docs` | Resumes and cover letters: the files, their history, their look and the resume folders |
| `settings`, `statuses`, `rules` | Settings, your status list, and automatic pros and cons |
| `prompts` | The prompts and notes of the AI features |
| `restore`, `trash` | Bringing back what was deleted |

### Exit codes

<!-- covers CLI-16 -->

| Code | Meaning |
| :- | :- |
| 0 | The command worked. |
| 1 | The command failed, for example because the app refused a value. |
| 2 | The command was typed wrong: an unknown command or option, or a missing value. |
| 3 | The app couldn't be reached or started. |

### What stays in the window

A few things have no command: choosing a logo or photo file,
[importing a spreadsheet](/guide/spreadsheet-import), the AI interview and the other AI chats. Use the window for those.
`two-weeks open` gets you there.
