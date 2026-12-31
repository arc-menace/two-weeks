# CLI and headless

**Only the app opens the database; the CLI is a client of a socket the app serves** (sc-104). Opening the
file from the CLI too would race the app's writes (the single instance lock stops a second app, not a second
process), and every write has to queue through one `writeTransaction`. The CLI starts the app headless when
nothing answers, so it never fails just because the window is closed.

**The socket serves the IPC handler table, not a second API.** `main/ipc/channels.ts` holds every handler that
needs no window; `registerIpc` and the socket both read it, with the same error filtering, so a CLI write gets
exactly the UI's validation. Both also check every call's arguments against `main/ipc/params.ts` before the
handler runs (sc-352), since neither the renderer nor a socket client is held to the TypeScript signature; a
misfit comes back as an `app` error naming the channel and the path (`company:create: input.name must be text,
not number`). The table checks shape only, typed against `IpcContract` so it can't drift; required text, ranges
and the blobs a handler already normalizes from `unknown` (`handlerChecked`) stay the handler's. Commands are compositions in `src/cli/` built on `shared/` rules, like the
renderer's. Pickers, the AI interview and `window:*` stay window-only. A socket write reaches the window the
way every write does (see data.md, "Every committed write announces what it changed").

**A path on the user's machine reaches main only through a socket-only channel** (sc-448). The window gets
a folder or file to use from a dialog, never a renderer message (documents.md), but the CLI has no dialog:
it types the path. `SocketContract` channels (`documents:proposeFolder`, `documents:writePdf`,
`applicationDocument:linkPath`) take the path and run what the dialog's channel runs on its pick, so the
refusals are the window's; the socket serves them beside the data channels and `registerIpc` never sees
them, so the renderer still can't send a path. They refuse a relative path (the app's working folder isn't
the caller's), and the CLI resolves one against its own folder first. Adding a folder refuses one that isn't
there, which a dialog can't pick, and writing a PDF refuses to replace a file unless asked, as the save
dialog asks first. `docs render` writes the file in main, rather than sending PDF bytes
back through JSON as `readRenderedPdf` would. `jobListing:parsePage` is socket-only for another
reason: only the browser extension has a page to send (extension.md).

**`params.ts` lists each model's fields a second time, on purpose** (sc-516). `object<T>` needs a check for
every key of `T`, and each shared field piece `satisfies Fields<…>` its model, so a field added to or dropped
from a model fails the typecheck until its check follows (pinned in `params.test.ts`). The copies can't drift;
they are only written twice. Blobs a handler normalizes (`handlerChecked`) aren't listed at all. Deriving the
checks instead fits badly: the Drizzle tables aren't the API's shape (ISO text for `Date`, tags in their own
table, blobs as JSON text, enums only in comments), and making the checks the source would turn every model
interface into a mapped type. A runtime schema the models adopt for another reason would end the copy.

**A site's rate limit is its own error kind, `rateLimited`** (sc-463), not `app`: it carries `host` and
`retryAfterMs` on the wire and in `--json`, so a script can wait and retry rather than parse the message, and
`apps add --url --title` fails on it instead of adding without the page, since a loop that kept going would
keep getting limited. The other `app` errors (a 404, a blocked page) still let `--title` add.

**One instance, routed by flags.** `--started-by-cli` (what the CLI passes) starts with no window and marks the app
CLI-started; a plain launch while headless opens the window, and a `--started-by-cli` launch while running does
nothing. A CLI-started app goes back to headless when its window closes and quits after 15 idle minutes
with no window, request or connection still opening (`TWOWEEKS_IDLE_MINUTES` overrides). A connection counts
from opening until its first authorized request, so the idle quit can't cut a CLI off between connecting and
asking, but only for 30 seconds, so a client without the token can't hold the app open. A CLI that starts
the app first writes `cli-starting.json` (its own pid, then its spawn's) so a second CLI waits on that start
instead of racing it. Every quit writes
`last-exit.json` in userData and startup deletes it, so the next CLI call that has to start the app can say why
it had stopped. The macOS dock shows a headless app in dev only.
The flag isn't `--headless` because Chromium has one of its own: under it a window opened later never appears, and
with the switch dropped at startup it appears drawn at 1x, blurry on a high-density display. Beta 7's CLI passes
`--headless`, and one that outlives an update (an MCP server left running, a browser's host on Windows) starts the new app with it, so the app
still takes it that way (`dropChromiumHeadless`) until no release that old is in use. On Windows a dev start puts a
process with a hidden console between the CLI and Forge,
whose Vite workers would otherwise each open a console window that stays for the app's life.

**The installed app ships the CLI as its own executable, a Node single executable** (sc-771), at
`resources/cli/two-weeks` (`Contents/Resources/cli/` on macOS). `scripts/build-cli.ts` bundles `src/cli` to one
CommonJS file and injects it into the Node that `fetch-tools.ts` pins; Forge's `packageAfterCopy` runs it before
signing. It costs about 90-125 MB per arch unpacked (36-39 MB compressed), twice that in the universal macOS app.
The other options: turning the `RunAsNode` fuse back on costs no size, but then any local process can run its own
code as the signed app, with whatever macOS has granted it; needing Node on PATH leaves out most users; a native
client means a second toolchain. `NODE_OPTIONS` is ignored (`execArgvExtension: 'none'`) for the same reason the
fuse is off. The folder is `cli/` because the app's own binary is also called `two-weeks`.
Node documents single executables on macOS for arm64 only, and injected x64 ones have been reported crashing
(nodejs/node#59553), so the release fails rather than ship an x64 half it couldn't run under Rosetta. Node 24.24.0's
did crash: postject needs 152 bytes free after the Mach-O header and it had 128 (nodejs/postject#111). 26.15.1 has 304.

**A build-time constant makes a CLI the shipped one** (`src/cli/build.ts`): it holds the version, targets the
install whatever `TWOWEEKS_CLI_APP` says, and may start it. From source the CLI still defaults to the dev app, and
`TWOWEEKS_CLI_APP=packaged` reaches an open install but refuses to start a closed one, since it can't know where
the app is and mustn't fall through to the dev app.

**The shipped CLI starts the app it sits in**, found relative to its own path, so two copies can't
cross. On Windows it starts the newest `app-<version>` beside its own: an update installs there while a CLI from the
old version may still run, and the old app would open a database the new one has migrated. On macOS it goes through `open`: spawned directly, macOS would put the app's file access down to
whatever ran the CLI (Terminal, a browser) and ask for the Documents folder again under that name. `open -W`
lives as long as the app, so its exit stands for the app's. A failed start names the app's own `main.log`.

**A CLI claims the start before it spawns** (`claimStart`): two apps launched in the same instant both got past
Electron's single instance lock and opened the same database, and agents do make parallel calls. The marker appears
with its text already in it (a hard link), so exactly one CLI gets it and no other reads half a file. A dead
CLI's marker is removed under a second one (`.clearing`), so a slow CLI can't remove the claim that replaced it.

**On Windows, PATH holds a `bin` folder of hard links to the CLI** (sc-235, `main/commandLine/`), beside Squirrel's
`app-<version>` folders since those change with each update. Squirrel's install and update hooks remake the links and its
uninstall hook removes them. A `.cmd` forwarding to the current version is what VS Code does, but cmd.exe reads an
unquoted `&` in an argument as a second command (PowerShell passes `--title "R&D"` unquoted), and an MCP client can't
start one without a shell. A hard link costs no space; a disk without them gets a copy. A running exe can't be
overwritten but can be renamed, so `two-weeks mcp` carries on through an update as `two-weeks.exe.<time>.old`, removed by
the next change. From `bin` the CLI starts the newest `app-<version>`. PATH is edited in the registry through
PowerShell: `setx` cuts it at 1024 characters and expands the variables in it. A hook has 15 seconds (10 to uninstall) and PowerShell can be
slow or blocked, so startup checks the links and PATH again (`refreshWindowsCommand`). That also covers a Settings change
made in the old version after an update has run its hook, which would link the old CLI.

**On macOS it is a link in `/usr/local/bin`, made from Settings** since that folder needs an administrator. The app
updates in place, so the link lasts. Deleting the app leaves it dangling, as nothing runs then.

**On Linux `/usr/bin/two-weeks` is the CLI, not the app.** Both packagers link that name to the app's own binary by
default, and users of either would type it; the app has a menu entry and `two-weeks open`. The packages own the
links, so Settings has no "Command line" group there (nor in dev), and a deleted `tw` comes back with the next update.

**`tw` is an extra**: never put over another program, and left out of docs, errors and MCP setup, which must work for
everyone. The user's choice is in `cli-path.json` in userData rather than the database, since an installer hook reads
it without opening one.

**A CLI from source is pointed at the shipped one, never refused** (sc-235). Each request says which `build` sent it; one
that doesn't is an older checkout, which drops response fields it doesn't know, so the app puts the note where that
checkout prints it: in error messages and `status`. A newer one asks for the note through `status` and shows it beside
the answer. The field is a hint for messages, not a check, as any client can send it.

**`easter-egg` is a listed command, not something added to other answers** (sc-235): an agent finds it in `--help` or the MCP
tool list and chooses to run it, so no answer carries anything unasked. The app gives the path of `assets/easter-egg.png`,
since a CLI run through a link on PATH isn't beside it. Keep the picture under 200 KB, as MCP puts it in the agent's
context, and free of metadata: the repo is public and phone photos carry a location.

**The socket is same-user only.** A Unix socket in userData (a named pipe on Windows, whose default ACL is
looser), plus a token the app writes to userData at startup and every request carries. The CLI works out
userData itself (`rpc/paths.ts`) since it has no electron; main warns if the two disagree. Dev and packaged
paths differ, so a dev CLI never reaches the installed app. Dates cross as `{"$date": iso}`.

**Commands are specs, one file per group** (sc-237). `commands/<group>.ts` exports `Command`s (usage words,
flags, `run`); a group too big for one file (`apps`, `journal`) is a folder with a file per subcommand group and
an `index.ts` that lists their commands in help order (sc-684). `run.ts` picks the one whose words are the longest prefix typed, parses only its flags and
checks positionals before connecting, and builds help from the specs; it takes argv, `connect` and the output streams as arguments, so tests drive it with a fake connection and `index.ts` only wires the process. A command's flag can't take a global one's name (`--json`), which would hide it (a test pins that). Edit flags leave a field alone when
absent and clear it when empty (`--title ""`). Form rules the window applies before a save (pay figures, status
presets, contact formatting) come from `src/drafts/`, which the node build includes for this.

**A CLI delete prints its own undo, since the window's history never saw it.** Every delete ends with
`Undo with: two-weeks restore <kind> <id> ...` and carries that argv in `--json`. `restore` takes the full
id rather than a prefix, as printed there or by `trash list`; it works for 30 days, until the startup
purge (data.md) removes the row; what a restore needs besides the id rides in the
printed command: a step's `--after`, a company's `--deletion` (the `CompanyDeletion` its delete returned, so
listings move back with their offices) and pay's `--listing` / `--step` (`compensation:restoreInto` brings the package back
into that slot in one write, through the owner's own update, so a refused relink leaves it deleted rather than
orphaned). Status options, pro/con rules and pay got restore channels for this; the window's undo uses them
too. `--yes` is asked only when a delete takes other rows with it (an application, a search with
applications, a company with applications, a contact on applications or references, a job with highlights or
references) or can't be undone (`statuses reset`).

**`trash list` rebuilds each restore from the database, so what a row alone can't say is stored at
delete time** (sc-455). A removed package's slot (`compensation.removedFrom`) and a moved company's
`CompanyDeletion` (`company.deletion`, which `company:restore` falls back to) are written by the delete
for window and CLI alike, since the owner let go of the package and the listings have moved; each is
cleared by its restore. Listing those rows without them was the other option, but then their printed
command would restore less than the delete's own undo line. A step's `--after` needs nothing stored:
`trash:list` derives it as the live step whose key sorts just before. The list shows only rows a restore
takes now: one whose owners are all deleted, a contact's link while the contact is deleted, and pay
whose slot is gone or holds other pay would each be refused.

**`two-weeks mcp` is the commands, not the channels** (sc-236). Each data command is one MCP tool whose
schema comes from its spec (placeholders and flags, all text, booleans or text lists, no extra properties)
and whose answer is its `--json` envelope, so an agent gets the CLI's lookups, prefixes and undo lines
rather than raw handler shapes; no raw `call` tool. The schema is checked in `mcp.ts` before connecting,
since a client isn't obliged to, and a failure is a tool error (`isError`) rather than a JSON-RPC one so
the agent sees it and can fix the call; the handler's own checks still run. Each call connects like a CLI
run, so it starts the app headless and reports `appStarted` the same way. The protocol (newline JSON-RPC:
`initialize`, `ping`, `tools/list`, `tools/call`) is written by hand rather than with the MCP SDK, which
would add a dependency tree for four methods; the SDK is the move once resources, prompts or progress are
wanted. Stdin is the protocol there, so a `-` source is refused (`reserveStdin`). Property names are the
placeholder and flag names as typed (`stepId`, `notes-file`), so a tool's flag help reads as-is.

**`prompts show` prints the assembled system prompt, not the user's settings** (sc-745). An agent
checking what a task will be told needs the whole thing in order (instructions, writing rules, notes,
guide, format, canary), and only main knows that order (`taskSystemPrompt`), so `ai:systemPrompt`
returns it, with every instruction part since no one session is being started. `ai:appPrompts` moved
onto the socket for `prompts set` and `list`, which copy and compare the app's text as Settings does.
`prompts reset` is the switch turning off, not "Reset to app prompt", so the own text is kept.

Adding it to Claude Code is `claude mcp add two-weeks -- two-weeks mcp`. In dev, with the checkout's own tsx rather
than `npm run cli`, whose banner lands on stdout:

    claude mcp add two-weeks -- <checkout>/node_modules/.bin/tsx <checkout>/src/cli/index.ts mcp

**One logical write is one channel** (sc-536). A save that needs a new company passes `newCompany` (a
listing's edit also `newHirer`) and the handler makes it in the same transaction; marking steps happened or
not is one `markComplete`. A client never sends a write and then a compensating delete for a failure, which a
crash or a failed delete would turn into an orphan, and CLI and window don't each reimplement the steps.
