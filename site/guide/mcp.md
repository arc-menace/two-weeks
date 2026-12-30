---
title: AI agents (MCP)
description: Connect an AI agent such as Claude Code to two weeks over MCP, so it can read and update your applications, journal and resumes when you ask.
---

# AI agents (MCP)

If you use an AI agent, such as Claude Code, you can let it work with your job search directly.
You ask in your own words, "add this job and mark it applied" or "which applications haven't
answered in two weeks?", and the agent reads and changes two weeks for you. The connection uses
MCP, the Model Context Protocol, which most agents support.

This is separate from the [AI features](/guide/ai) inside the app and doesn't depend on the "AI
features" switch. Those are tools the app runs for you. Here an agent you run uses the app.

## Before you start

<!-- covers SET-120 -->

The agent reaches two weeks through the `two-weeks` command, so
[turn the command on](/guide/command-line#turn-the-command-on) first. Check it in a new terminal:

```sh
two-weeks status
```

## Connect your agent

<!-- covers CLI-175 -->

In Claude Code, run this once in a terminal:

```sh
claude mcp add two-weeks -- two-weeks mcp
```

Other agents and apps have a settings file or a form for MCP servers. Add a server named
`two-weeks` that runs the command `two-weeks` with the one argument `mcp`. In the JSON format most
of them use, that is:

```json
{
    "mcpServers": {
        "two-weeks": {
            "command": "two-weeks",
            "args": ["mcp"]
        }
    }
}
```

Your agent's own documentation says where this goes. Restart the agent afterwards so it picks the
server up.

You never run `two-weeks mcp` yourself. The agent starts it when it needs it, and the app doesn't
have to be open: the first request starts it in the background with no window.

## Try it

Ask the agent something it can only answer from your data, for example:

- "List my applications that are at the interview stage."
- "Add this job to two weeks and mark it as applied today", with the listing's link.
- "I have a phone screen with Riverbend Health on Thursday at 2. Put it on that application."
- "Read my journal and tell me which jobs have no highlights yet."

The first time, the agent will likely ask your permission to use each tool. If the window is open,
you see its changes there as it makes them.

## Review what the agent changed

<!-- covers CLI-15, CLI-168, CLI-172 -->

An agent can misread a request, so look over its work as you would anyone's. Its changes show in
the window like your own.

Undo in the window (Ctrl+Z, or Cmd+Z on macOS) doesn't cover an agent's changes. A delete can be
brought back for 30 days: ask the agent to restore it, or run `two-weeks trash list` in a terminal
and then the command printed for it. For a resume or cover
letter, find its path with `two-weeks docs deleted` and run `two-weeks docs restore` with it. See
[Undo a delete](/guide/command-line#undo-a-delete). An edit has no undo of that kind, so for an
edit, tell the agent what to put back. Documents keep [their history](/guide/resume-history).

## How it works

### What an agent can do

<!-- covers CLI-175, CLI-176, CLI-177 -->

Each command of the [command line](/guide/command-line#command-groups) that reads or changes data
is one tool for the agent, named by the command's words joined with `_`: `apps list` is
`apps_list`, and `journal jobs edit` is `journal_jobs_edit`. So an agent can do what the command
line can: applications and their timelines, companies, contacts, the journal, resumes and cover
letters, settings, and restoring deletes. Changes go through the same checks as changes made in
the window.

`status`, `open` and `quit` are not tools, and the things that
[stay in the window](/guide/command-line#what-stays-in-the-window) are out of an agent's reach
too. Where a command reads text from a file, the agent gives a file's path.

### What the agent sees

The connection between the agent and two weeks stays on your computer. What the agent has the app do can still
go online, as it does in the window: adding an application by its link reads that page, for example, and usage
data is sent if you have it on. The agent asks for data on your computer and gets it, and from there it is
handled like anything else you give that agent: what it reads usually goes to the company that runs its model.
That can include your contacts' names and details, your pay figures and your notes. If that matters to you,
use an agent that runs a model on your own computer, or don't connect one. The [privacy page](/privacy) lists
what the app itself sends.

### If the agent can't find the command

Some apps don't search the same folders a terminal does, and report that `two-weeks` can't be
found. Give them the command's full path in place of `two-weeks`. In a terminal, `which two-weeks`
prints it on macOS and Linux, and `where.exe two-weeks` on Windows.
