# AI

**Every AI feature runs through an `AiProvider`, never a CLI directly** (sc-239). `provider.ts` is the
interface: detect, list models, start an `AiSession` (send a turn; stream text, end each turn with usage;
stop) and word a failed turn for the user. Capabilities (effort, web tools, tool-free run, max context)
let a feature hide what the provider can't do, as the interview does with Thinking. Prompts stay neutral;
flags, scratch directories and error wording live in the provider's file. `startAiSession` in
`providers/index.ts` tracks every session so quitting stops them all; idle timeouts (sc-230), exit
errors (sc-229) and tool lists (sc-232) belong there or on the interface, not in features.
A session's `closed` settles once it has exited and its provider has cleaned up (the CLI providers'
scratch folder, `providers/scratchDir.ts`), and `aiSessionsClosed()` gathers them: the quit holds for it,
so a folder isn't left in temp, and tests await it rather than poll the disk (sc-551).

**A session gets one kind of tool at most** (`AiTools`, sc-290): none, web search (and fetch where the CLI has one), or read-only
file tools held to one folder. A session that holds the user's private data and can reach the network
could be led by a fetched page to send it out, so the web never goes with reading the user's files, nor
with their journal, notes or applications in the prompt (sc-232): company research, the one web
session, gets only the company's own fields and facts. Each kind is a provider capability (`webTools`,
`folderTools`), checked in `startAiSession`. A task needing web is refused without it; the resume
chat's folder is a help, so without it the chat runs tool-free and its prompt and panel don't mention it. Only a provider whose CLI itself refuses reads outside the folder
gets `folderTools`: Claude Code does (tried, `ai-providers.md`); `agy` doesn't, below.

**Web search is its own opt-in, off by default** (`aiWebSearchEnabled`, decided with the user). Turning
on AI says yes to a model on this machine, not to that model reaching the internet, so `prepareAiTask`
refuses every `tools: 'web'` task until "Allow web search" is on, and the renderer hides them through
`research.available` (Settings shows the research pickers disabled, with why, and the company page does the
same with "Research with AI", so the feature can be found while the switch is off). One switch for the
capability rather than one per feature, so a later web task is covered without a new setting. The same
switch lets research run on Codex and Copilot (`webTools` without `webToolsOnly`), whose web session is
held to the web only by turning their other tools off one by one, untried; Settings says so under the
switch. Before it, research was refused on them for that reason; the user chose to let the switch carry
the risk, which is small since research's prompt holds only the company's public fields.

**The app caps the sessions it starts on its own, never the user's** (sc-290, decided with the user).
`MAX_APP_SESSIONS` (2) in `startAiSession` refuses an app-initiated session (`appInitiated`, set per
task in `TASK_SETTINGS`: company research's queue) past the cap, counting ones still starting. Research
runs one at a time, so the cap is a backstop for later background jobs. The user's chats are never
stopped or refused: past `RECOMMENDED_LIVE_CHATS` (3) live resume and question chats, the start answers
the count (`liveUserChats`) and the panel warns. A count from main, since a stopped session can still be
exiting and only main knows when it is gone.

**Every feature reaches a model through `prepareAiTask` (`aiTask.ts`), and lint refuses any other way.**
Each feature used to read the user, pick the provider, model and thinking level, build the prompt and word
its own errors; the copies drifted (the interview and the spreadsheet help never checked the AI switch,
and a job whose CLI quit silently was reported three ways). A feature now names its task and gets back
what it will run on and a `start`. In that one file:
- The AI switch: off, or no user yet, refuses every task with "AI features are turned off."
- `TASK_SETTINGS`: each task's tools and how its errors tell the user to retry. Which saved model and
  thinking level it runs, and the provider model it falls back to, are `AI_TASK_SETTINGS` in
  `shared/aiTaskSettings.ts`, so the renderer's pickers show a task's model and level through the same
  rule (`deviceStore.taskModel(task)`, `taskEffort(task)`) and can't drift from what runs. Their saves
  still name the setting, since each picker writes one field. A new task is a line in each. The
  interview's pickers aren't saved settings, so it passes them as `pick`, checked against the provider.
- The system prompt (`taskSystemPrompt`) and the token log's feature name, from the task's folder.
- A failed turn as UI text (`end.error`): the provider's wording, the stall message, or the canary message, which each
  feature ends with how to carry on. A reply without the canary also ends the session there.
- `shutdownAi()`, all `main.ts` calls on quit. A queue, conversations still starting and sign-ins add
  their own stop with `onAiShutdown`, since `stopAllAiSessions` only sees sessions that have started.
- Prepare is split from `start` so a feature can refuse before its own slow work (a page fetch, a queue).

**The interview and both chats are `AiConversation`s in an `AiConversations` registry**
(`aiConversation.ts`). A conversation is held by its session id and, when it has one, its key (a
chat's document front matter id or question id, sc-290): `find(key)` is how main reaches a document's
chat, and a new session on a key stops the one before. Both, since a stopped session's late events
must not reach the next one, which a key alone can't tell apart. The base takes each reply's text once whether the provider streamed it or not,
allows one reply at a time and counts its tokens over hidden fix-up turns. The registry holds an id from
the start call until the session is gone, so a second start with it is refused and a stop during the
start cancels it; three hand-copied versions of that had already diverged (the question chat checked its
id, then awaited before claiming it). Blocks, events and transcripts stay in each feature. The fix-up loop
(send back what failed as a hidden turn, up to `MAX_FIX_ATTEMPTS`) is the base's `sendFixUp` over a
`FixUps` count kept in the reply, so a new reply starts with its tries back; each feature words its own
prompt and what the user sees when the tries run out. The chats' and the interview's message box, message
bubbles and bottom-pinned scroll are shared too (`ui/ChatInput.vue`, `ui/ChatMessages.vue`,
`composables/chatScroll.ts`); the panel and the dialog differ only in size (`compact`).

**Conversations stop when their page does, not only on quit** (sc-227). Packaged macOS outlives its
window, and a reload or renderer crash quits nothing, so a mid-reply session kept spending tokens for a
page that was gone, and a new one couldn't see or stop it; `onScopeDispose` in the renderer doesn't run
on unload or crash. Navigation counts on commit (`did-navigate`), so a reload cancelled over unsaved
work keeps its sessions. `stopAllConversations()` stops every registry rather than the sending
`webContents`' sessions: there is one app window, and the dev log window starts none. Company research is not a conversation, so it
keeps running across pages as meant; one-shot tasks (resume import, spreadsheet help) end on their own.

**A conversation's turn is one phase, moved only along a transition table.** Separate flags could say
impossible things (a reply on a gone session), and a move the table lacks throws, so a bug shows instead
of drifting. State that only means something during a reply lives in the `replying` phase's `reply`
(filters, fix-up counts, errors), so it can't outlive it. The renderer state of the interview
(`interviewState.ts`) and of the chats (`resumeChatState.ts`, sc-447) is a pure reducer with its own table, so the
stale-session check for events and late IPC results is in one place rather than in each async call, where
one was missed. What the model is doing in a chat reply (thinking, editing, checking) is one value of its
reply, not two flags. Writes into the editor buffers stay outside the chat reducer: it takes the buffer as
it reads now and decides, the composable writes. A stopped turn remembers the
session it stopped from, since main can end a session before the call that failed on it answers, and that
failure must still take back the bubble the transcript never got.

**The dev trace shows a conversation as the model saw it, and only crosses to the renderer while
developer features are on** (`aiTrace.ts`, `shared/aiTrace.ts`, `composables/aiTrace.ts`). Features pass
the renderer only what the user may see, so a wrong edit or a fix-up loop can't be read from the chat.
- `AiConversation` sends the system prompt, each turn as sent (fix-ups included) and the reply, every
  piece already marked shown, hidden or system; the renderer only draws the marks.
- Main sends nothing until the renderer asks (`dev:setAiTrace`), which `App.vue` does for as long as
  "Developer features" is on, not only while the view shows: flipping the view on mid-chat then has the
  whole chat. A session started before that has no trace.
- The reply's marks come from the filters that did the hiding, not from reading the text again: a
  second reading drifted from what main did. The canary gate (in `startAiSession`, so its cut is
  traced) and each `TaggedBlockFilter` mark what they pass on or keep back as it settles, and
  `SpanChain` lays each filter's marks over the shown text of the one before, since chained filters
  each see only what the last let through. A piece goes out once every filter has settled it, so a
  tail held as maybe half a tag waits with the filter. A conversation names its reply's filters in
  order (`traceFilters`).
- A turn says where the user's words are as it is built (`joinTurn`, `fillTurn` with `userTurn`)
  rather than the trace searching for them, which a transcript quoting the same words could fool.
- The renderer keeps the last 30 sessions in memory. Nothing is written to disk or the log: a turn holds
  the journal.
- Gaps: thinking isn't traced, since providers pass on only text. A paused interview reopened after
  leaving the page is a new renderer object, so its earlier sessions' traces can't be reached. Output
  that arrives between Stop and the session ending is marked shown though no bubble took it, since no
  filter saw it; so is a tail a filter still held as maybe half a tag when the reply was stopped. Text
  the canary gate still held when the session exited mid-turn (space, half a 🐤) isn't traced, since
  `startAiSession` ends the gates only at a turn's end.

**Adding a provider** is one file in `providers/` implementing `AiProvider` (with an `installUrl`, linked
when nothing is installed), plus its line in `PROVIDERS`. Model ids come from the provider; the device settings row stores `aiProvider`, `aiModel`, `aiEffort`
and a model (and effort, where it matters) per feature, with a null or dropped model falling back to the
provider's `defaultModel`, `smallModel` or `writingModel` at use. A provider marks a model `limited`
(Haiku, Copilot's Auto, Codex's minis) and every picker warns while it is chosen, rather than hiding it:
some plans offer nothing else, and it may still do for a light task. The resume chat has its own pair,
defaulting to the writing model at medium, since editing a whole document wants the strongest model
while the interview is fine on the default. The interview has its own pair too (`interviewAiModel`),
apart from `aiModel`, which the imports read: it is a conversation the user sits through, where speed
and depth are a different trade than a one-shot import. `UpdateDeviceSettings` checks a changed model against the provider but lets an unchanged one
through, so a retired model doesn't block other settings. Feature tests run on
`test/main/ai/fakeProvider.ts`; the provider's own wire format gets its own suite.

**Claude Code is the first provider: one long-lived `claude -p` per conversation.** Stream-json both ways;
`ClaudeSession` keeps text deltas, the final message and the per-turn `result` with usage. The CLI is
isolated from the user's setup (`--tools ''`, `--setting-sources ''`, `--strict-mcp-config`,
`--disable-slash-commands`, `CLAUDE_CODE_DISABLE_CLAUDE_MDS`, an empty temp cwd removed on exit). Never
spawned through a shell, since cmd.exe can't pass empty or multi-line args; a `claude.cmd` shim is
unwrapped to what it launches, read from the shim since pnpm keeps the package elsewhere (its
NODE_PATH, which points node at pnpm's global store, is carried over: sc-459), and the system
prompt goes via `--system-prompt-file`.

**A CLI session ends on `close`, not `exit`** (sc-229, `cliProcess.ts`). Node can fire `exit` before stdout
and stderr are read, which lost a final `result` and cut off stderr. A second after `exit` it ends anyway,
so a child the CLI left holding its pipes can't keep a session (or a stop) open. An exit error goes through
the provider's `describeError` like a turn error, since an expired login can kill the CLI rather than fail
a turn.

**`findCli` searches the login shell's PATH and hands it on** (sc-228, `cliCommand.ts`, `loginShell.ts`), for
`claude`, `codex` and `copilot` alike, since each can be an npm install (sc-122, sc-394). A GUI launch on
macOS gets `/usr/bin:/bin:/usr/sbin:/sbin`, missing nvm/fnm/Volta installs, and a Homebrew npm `claude` is
a `#!/usr/bin/env node` script that exits 127 without node on PATH. A found PATH is kept for the run; a
failure is kept for a minute (sc-458), so a hanging shell costs its timeout at most once a minute but one
slow read at boot doesn't hide `claude` until restart. csh/tcsh get `-ic`, since they take `-l` only as the
sole argument; an interactive csh still reads `.cshrc` (sc-461). Detached with no stdin, since an
interactive (`-i`) shell would take over the terminal an `npm start` runs in. Skipped on Windows, where GUI apps already get the user's PATH.

**Antigravity (`agy`) runs the same way, but its prompt and tool list come from an agent file** (sc-285).
It has no `folderTools` (sc-290): nothing shows its file tools stay in one folder, and its cwd holds the
agent file, which would then sit in the user's resume folder.
`agy` has no system prompt or tool flags, so the temp cwd holds `.agents/agents/two-weeks.md` with
`tools: []` (or the web list below) and the prompt as its body, picked with `--agent`. Turns go in as
`{"event":"user","message":{"content":…}}`; `AgySession` reads `step_update` text deltas and the per-turn
`result`. `-p` takes the prompt as its value, so it's passed as `--print=`. Effort is part of the Gemini
model ids (`-low|medium|high|xhigh`) and `--effort` is rejected for the others, so `agy models` is folded into
one model per base and the effort picks the id (`max` asks for `xhigh`, as on Codex, or the nearest level
the model has); the listing is cached per run. A failed listing is
reported as `modelsError` with no models, never a guessed list, so no one picks a model the CLI no
longer has (sc-527); it isn't cached, so Settings' "Try again" asks again. The list moves with each Gemini
release, so the defaults are read from it (sc-735): Gemini 3.8 Flash while it is listed, else agy's first
model, rather than an id to bump each time. A saved model agy dropped runs on that default but stays
saved, in case it comes back. One saved as a single level before its levels were folded (`…-xhigh`) runs
on the folded model at the task's saved thinking level (`variantIds`).
A `tools: 'web'` session's agent lists only `search_web` (sc-422), which also answers for a URL; agy
has no separate fetch tool (`read_url_content` is accepted but not offered). Tried with agy 1.5.25 and
`--dangerously-skip-permissions`, asked to search, run a shell command and write a file: only the
search ran, and the model saw just `search_web` and `manage_task` (always added; it can only list or
stop tasks, never start one). An unknown tool name fails the run, so a renamed tool is an error, not a
quietly wider list. Gaps: every session is saved to agy's conversation history, and the user's global
rules or skills may still load.

**Codex runs as one `codex app-server` per conversation, not `codex exec`** (sc-122, `codexCli.ts`).
app-server keeps a thread for many turns, as `claude -p` does; `exec` is one turn per process. It is
JSON-RPC over stdio: `initialize` (with `clientInfo.name`, which OpenAI's terms ask of app-server
clients), `account/read`, `thread/start`, then one `turn/start` per message, queued so a message sent
mid-turn waits rather than steering the turn. A missing login ends the session before any thread
starts, so it reads as a sign-in error, not a failed turn.
- Isolation: Codex has no "no tools" switch, so each piece is turned off with a `-c` override (shell,
  image viewing, goals, apps, web search, bundled skills, MCP servers, AGENTS.md, history), plus an
  empty cwd, a read-only sandbox and approvals `never`. Any request the server sends (an approval) is
  refused, so nothing waits on one. The system prompt replaces Codex's own through
  `model_instructions_file`. app-server has no `--ignore-user-config` or `--ignore-rules` (0.166 exits on
  them), so the user's `config.toml` loads under these overrides. Tried on 0.166 by asking a session to
  list its tools: `apply_patch` (no switch found; the read-only sandbox refuses writes), a clock and MCP
  resource reads (no servers) remain. Turning off more of `codex features list` (unified_exec,
  multi_agent, browser_use...) swapped in `exec` and agent tools, so only the listed ones are off. Re-list
  after a Codex update, since an unknown setting only logs a warning. No `folderTools` until shown.
  A web session sets `web_search="live"` (`webTools`, not `webToolsOnly`); tried: it searched and had no
  shell or file reads.
- Models and the login check each run a short-lived app-server (`codexQuery`), since Codex has no plain
  command for either. Models change with each release, so the default, small (a "mini" model) and
  writing models come from the listing rather than a hardcoded id; the fallback shows only before the
  first listing, and a session's model is always checked against it. Effort is the nearest level the
  model lists, `max` asking for `xhigh`.
- Tokens: `thread/tokenUsage/updated` is the thread's running total, so a turn's count is the
  difference from the last turn's end.
- Errors: a failed turn's `codexErrorInfo` and a JSON-RPC `-32001` (overloaded) are put in front of the
  text as `[kind] text`, the one string `describeError` gets, which words the login, usage limit,
  overload and full context and shows the rest without the tag.
- Sign-in is app-server's ChatGPT login (sc-741): `account/login/start` gives the page, and the process
  stays up until `account/login/completed`, since the browser's redirect lands on a localhost server
  app-server runs for that login. So there is never a code to paste, and the card learns that from
  `AiSignInStart.takesCode`, per sign-in rather than a provider capability, since it is the login flow's
  property. app-server leaves opening the page to its client (`claude auth login` opens it itself), so
  the card opens it, flagged by `opensPage`. Cancel asks `account/login/cancel` before stopping the process. API-key login is left to
  Codex's own setup.
- Gap: `history.persistence` covers only the history file, so each thread is likely still saved to
  Codex's own sessions folder, as agy's are; an ephemeral thread, if app-server has one, would end that.
  `toolFreeRun` is set on the strength of the flags above and waits on the live test.

**GitHub Copilot runs `copilot --acp`, one process and one ACP session per conversation** (sc-394,
decided with the user over `-p` per turn, which would pay a cold start and leave a saved session every turn).
Turns go one at a time, since a turn's end is its `session/prompt` response. Tried with 1.0.121:
- ACP takes no system prompt (no `systemPrompt` session capability), so it comes from a custom agent,
  as with agy, picked with `--agent`.
- Each session gets its own `COPILOT_HOME` in its scratch folder, holding that agent. Copilot saves every
  session, unencrypted, under its home, along with memories, so this keeps the journal out of the user's
  `~/.copilot` and their plugins, MCP servers and agents out of the session. The login is in the system
  keychain, so it still works. Gap: where the CLI keeps its login in a plain file under `~/.copilot`
  instead (no keychain), the session looks signed out.
- No tools: the agent's `tools: []` still leaves Copilot's own `skill` and `sql`, so `--available-tools=`
  (empty) goes too; asked to run a command and write a file, it said it had no tool to. With it the CLI
  sends "Info: Disabled tools: ..." as a message chunk with no `messageId`. Chunks without one are the
  CLI's notices, not the model's, so they are dropped, unless the turn has no model text: then they are
  its error ("only Auto mode is available on your plan" came that way).
- Signed out, it refuses `session/new`; the session then ends with that error, worded by `describeError`.
  ACP's auth-required code (-32000) is marked as such, since the CLI's own signed-out text was never seen.
  No status or login command the app can run, so no sign-in card (the `agy` way).
- A permission request gets the request's own reject option, which lets the turn go on; cancelled
  would end it. In a web session a `fetch`-kind request is allowed once instead.
- `webTools` is `web_fetch` alone (it has no search): `--available-tools=web_fetch` and an agent with no
  `tools:` line, which would otherwise narrow it to none. Untried on a real install, and not
  `webToolsOnly`. No `folderTools`, as for agy.

**A local model server is one "Local model" provider, over HTTP rather than a CLI** (sc-121,
`providers/local.ts`, decided with the user). Ollama and OpenAI-compatible servers (LM Studio, llama.cpp)
share it: the kind is whichever of `/api/version` or `/v1/models` answers, so Settings needs one address
field rather than a provider per server. The address is a device setting (`localAiUrl`, null for Ollama's
default) and is loopback only, checked on save and again on every request, with redirects refused: a
remote address would send the journal off the machine, and remote APIs are the API-keys provider's
(sc-395). The field shows whether or not anything answers, since a server on another port is only found
once its address is saved. Requests go through plain `fetch`, not `siteFetch`: it is not a website, and
the per-host spacing would only slow a stream. Settings are read from the row directly, since the user
handler imports the registry.
- Stateless: a `LocalSession` keeps the history, canary included, and sends it whole each turn, one turn at
  a time. A failed turn is left out of the history and the session lives on, so the next message retries.
- Ollama gets `options.num_ctx` on every request, from `localAiContextTokens` (a user setting, 32K by
  default): its own default is 4K below 24 GiB of VRAM and it cuts an overlong prompt rather than refuse
  it. OpenAI-compatible servers set their context when they load a model, so they get none, and Settings
  disables the field for them: LM Studio refuses a prompt over its own load size (8K or less by default)
  whatever the field says.
- The context is 32K to 1024K, in whole K. 8K and 16K were dropped: the shared writing rules alone are ~3.6K
  tokens and resume chat's prompt ~10K before the resume, so under 32K almost no task fits, and Ollama's
  cut drops the instructions first.
- Effort is Ollama's `think`, only for a model whose `/api/show` lists `thinking`: gpt-oss takes a level,
  the rest true/false with low as false, since low is the one-shot tasks' default and a local model is
  slow enough already. Thinking output only feeds `onActivity`.
- No tools at all (`webTools`, `folderTools` false), so company research is unavailable.
- `userPaced`: a local model runs at the speed of the user's hardware (209-295s for "Read with AI" in
  `ai-providers.md`), so one-shot tasks drop their fixed `timeoutMs` (`AiTask.fixedTimeouts`) and the stall
  limit is the user's `localAiStallMinutes` (3 by default, up to 30) instead of `AI_STALL_TIMEOUT_MS`; it
  covers a cold model load, which sends nothing. A scaled fixed limit was the alternative; the user chose
  the adjustable stall limit, since a model that keeps streaming is still working.
- Model ids are what the server has installed, so the provider's model tiers are empty and
  `modelOrDefault` falls back to the first one listed.

**The app can run a provider's own sign-in for the user** (sc-391, `signIn.ts`). A provider may implement
`signedIn` (shown with the install state) and `signIn`, which starts its CLI's login in the background; `agy` has
no login command or status, so it implements neither and keeps its terminal hint in `describeError`. Start and finish are
separate calls so the renderer gets the page's url while the login waits. The pasted code goes straight to
the CLI's stdin and is never kept, which keeps this on the right side of `ai-providers.md`'s credentials rule.
Settings rechecks on every visit, since a login can expire while the app runs. A check started while one
is running joins it (`loadAiProviders`), since each runs every provider's CLI. One the user asks for, or that
follows a sign-in or a new server address, starts again (`fresh`): the running one may have looked before the
change. Only the latest check's reply is kept. A chat whose turn
or CLI failed on the login offers the same card under its error: `isSignInError` marks it in
`aiTask.ts` and the error event carries `signIn`, rather than the renderer matching wording or
running `auth status` after every error. Signing in there stops the chat's session, since a
running CLI isn't known to pick up the new login. Gap: the one-shot tasks (Read with AI, research,
imports, claim check) still show only the "Sign in from Settings" text.

**Apple Intelligence isn't a provider: its on-device model is too small** (tried 2026-10). macOS 27's
`fm serve --socket` speaks Chat Completions and worked end to end, but the context is ~4K tokens ("Read
with AI" sends up to 100K chars of page) and in the interview it invented projects, dates and details the
user never gave. Revisit if Apple ships a larger model. If it returns: socket paths over 104 bytes fail
silently, and `fm` needs `sudo fm license` once per machine.

**Every session's tokens are counted in `startAiSession`**, not by each feature or provider. It wraps
`onTurnEnd`, sums `usage` into the session it returns (`TrackedAiSession.usage()`) and logs the total with
the session's `feature` (its prompt folder) when it ends; `AiTurns.usage` reads it. Providers may also
report a turn's count mid-turn (`onTurnUsage`); the total includes it until the turn's end replaces it.
Claude's comes from each assistant message's usage, kept per message id since every content block of a
message repeats it. Claude's input count
adds cache reads and writes, since a tool-using turn sends most of its input from cache. Company research
and the interview show it.

**Every reply must open with 🐤, checked in `startAiSession`** (sc-231, `canary.ts`). A model that drops a
line it was told to start every reply with has likely lost its instructions (a full context, a confused
long chat), so the reply can't be trusted. The line is last in every system prompt (`prompts/shared/canary.md`),
after the format, so no own prompt or note can drop it. It is checked below the features so none of them
can apply a bad reply's blocks before knowing.
- One gate per handler, since a provider may send a turn streamed and again whole; the whole messages decide.
- Leading space and text after it on the same line pass: the point is a coherent model, not exact layout.
  A turn with no text passes, since there is nothing to drop.
- A chat (interview, resume chat) shows an error and ends its session, and the next message carries on in a
  fresh one from the transcript, the existing resume path. Retrying in the same session would ask the model
  that just lost track. A one-shot job fails with "try again", since it has nothing to carry on from.

**A turn that sends nothing for `AI_STALL_TIMEOUT_MS` (3 minutes) ends as stalled, in `startAiSession`**
(sc-230). A stalled network or a CLI hung before its first line otherwise left a chat on "Thinking..."
for good, with only an end that threw the conversation away. Providers call `onActivity` on any output,
thinking and tool events the features never see included, so a long think doesn't trip it; the limit is
on silence, not on a turn's length, which `AiTurns`' `timeoutMs` covers. The turn ends with `stalled`,
worded in `aiTask.ts` with the task's retry, and the session is kept, since the process is still alive
and holds the conversation; its late output for that turn is dropped. A second stall before the first
turn's end means nothing is coming (or the CLI merged the queued message into the stuck turn), so the
session stops and the feature's usual carry-on-in-a-new-session path takes over.

**Whether a session is over is read from `TrackedAiSession.state`** (sc-366), so no feature keeps its
own flags that can drift from it; `AiTurns` keeps only why it stopped the session, to word the exit.
`CliProcess` decides for both CLIs, since only its process knows it has gone, and reports it up through
`onExit`. `AiConversation` keeps its own phase, since that also holds whose turn it is.

**One-shot jobs use `AiTurns`** (`aiTurns.ts`) on a prepared task: a session with each turn awaited as
its text, and `askParsed` sends an unreadable tagged block back (twice by default, as the interview
does). It words every way a job ends, so features only catch what they treat differently: an
`UnreadableReplyError` is already "The AI's answer couldn't be read.", a `timeoutMs` that passes or a CLI
that quits without answering is an `AppError`, and `TurnsClosedError` means only that the caller stopped
it (its `AbortSignal` or `close`). The import's AI help (sc-164), "Read with AI" (sc-85), resume import
and company research use it.

**The interview is told what the rest of the journal holds.** Main reads location, links, education,
certifications, awards (flagged when they came from this job), highlights outside any job (sc-376), the general notes and skills (years and notes)
into the opening message (`{{background}}`, `interviewBackground.ts`), so the model doesn't ask for them.
Email and phone stay out: the model has no use for them. Other jobs aren't sent yet.

**An interview on a saved job reads the job in main and suggests changes, not a replacement.** The
renderer sends only the id. Entries go to the model under refs (`entry-1`), so it never copies uuids and
can only touch this job's entries. The working copy keeps each saved entry's id beside its ref, and a
removal on a saved entry is only a suggestion. "Save changes" turns the working copy into entry changes
(`entryChangesFromInterview`) and writes them with no review form: the draft panel is already where the
user reviews and edits, so a second pass was just a click. Rewrites that change nothing drop out.

**The opening reply may not change the draft.** On a saved job the model liked to "clean up" every entry
before the user had said a word. Main hides and drops blocks in the opening (not in a resume's first
reply, which carries the user's message) and tells the model with the next message, rather than
sending them back as errors, which would only ask for them again.

**One interview engine, a spec per kind of journal item.** `interview.ts` runs every interview (sessions,
transcripts, update blocks, edits); an `InterviewKindSpec` (`interviewKind.ts`) brings what differs: the AI
task and prompts, the update tag and the item's own fields, how a saved item is read and how a new one
starts from its form. A working copy is the item's own fields (`subject`) plus highlights. An
interview is keyed by a target, `{ kind, id }`, with a null id for a new item's form. Separate engines
per kind were the other option; the session, transcript and fix-up handling is most of the code and
would have been copied.

**Outside work is one interview over the whole section, not one per highlight.** A highlight is a
few lines; the interview that helps is the one that sees them all, merges duplicates and asks what is
missing. So it is a section kind (`section` in its spec): its id is always null, it has no form, its
`subject` is null (`set` is refused) and it always starts from every highlight outside a job, as a
saved job does from its entries. Its done transcripts are the section's history, and its Save sends
the entry changes to `journalEntry:saveStandalone`, one transaction, undone like a saved job's.
Education and awards go the other way: one item each, fields only (`maxEntries: 0`), new from the card
or saved. An award's job link stays out of the interview, so the AI can't move it; the card's pick or
the saved one is kept. Each kind has its own task and prompts, so Settings can edit each, but they
share the interview's one model and thinking level (`interviewAiModel`): a choice per kind would be
three more settings for the same kind of talk.

**Interview transcripts are files in `userData/interviews`, written by main** (`interviewTranscripts.ts`, on `transcriptFolder.ts`).
One JSON file per conversation, beside `images/`: bulky text read whole, so not the database. Main writes
what the user saw (never the hidden blocks) and the working copy after each turn, message and edit, atomically and in order per file,
so a crash loses only the reply in progress. `open` ones come back on the Journal page; a new session
resumes one by being sent the conversation so far (`resume.md`), not through a provider's own resume, so
it works the same for every provider. `done` ones are an item's history, sent to later interviews on it
(capped at 40K chars). A finish or delete closes the live session first, so no late write reopens it.
A delete doesn't touch them, which keeps undo simple: a deleted job's transcripts stay until the
30-day purge in Settings, or until the job itself is purged at launch (data.md), which deletes
them. Backups include them (data.md); no export does.
The Journal asks for the open one of every item on each visit, and done ones pile up until a purge, so
`interviewTranscripts.ts` keeps each open transcript's target by id: read from the folder once, shared by
lookups that arrive meanwhile, and changed by every write and delete. A lookup reads only its target's files,
and the file still decides, so an entry whose file is gone or no longer open costs a read and nothing else.
What could hide an open one drops the index instead: a failed write or delete, and a read the disk refused part
of (a file another program has locked), which would otherwise offer "Interview me" over a saved interview until a
restart. The purge drops it too, as it deletes in the folder itself. It lives with the folder in the object `createServices` installs (`createTranscripts`), so each start has a new one, and a restore only lands before that.
Transcripts held in memory were the other option; this holds no text. On the page, a saved item's or
section's dialog is built at its first open and kept (`opened`, `journalInterview.ts`), not one per item per visit.
Token counts live there too, per reply and in total, since a resume starts a new provider session whose
own count starts at zero. A reply's count includes its hidden fix-up turns: to the user it is one reply.

**The interview fills in a working copy as it goes, with small changes, not a result at the end.** An
early version had the model write the whole job once, at the end, from a long conversation, which made
mistakes hard to see until then. Now each reply may end with a tagged block of changes (`set`, `add`,
`update`, `remove`); `UpdateBlockFilter` hides it from the stream (holding back a possible partial tag)
and main applies each block as it closes, so the panel changes while the reply streams. Changes rather
than a full copy each turn, so the model can't garble what it didn't mean to touch. Each change is
checked alone: a bad one is skipped and sent back for a retry (up to twice), and the others stay.
So the dialog has one way out, "Save changes" (on a new job it fills the form): a "Wrap up" that asked
the model to finish the draft, and an "End interview" beside it, were dropped as unclear and as
redundant once the draft was always current. A session left running ends on save, discard or leaving
the page.

**The user edits the working copy in main too, only between turns** (`EditInterview`, by transcript id
so it works on a paused interview). Locking it while the model has the turn is what keeps the two from
writing over each other. Main notes what was edited (`userEdits`) and sends it, as it is by then, ahead
of the user's next message (`user-edits.md`). Save writes the experience and its entries in one
transaction (data.md), so a refused entry saves nothing and the interview is kept to save again. The
company follows one rule on both flows (`companyIdFor`): the AI sees the job's company, so a different
name means the user changed it. On a new job that only holds if the AI hears of the form's company
after a fill too, so a company changed on the form since main last saw it (the transcript's `draft`)
becomes the user's edit to the working copy (the job spec's `takeForm`) when the dialog is shown again
(`SyncInterviewForm`, so the next fill needs no message first), with a chat note. A message or resume
also checks, without a note, as a fallback. Company only: a fill replacing the other fields is the
point of it (sc-651).

**"Read with AI" on a listing is a button, not an automatic fallback, and reads the page again** (sc-85). It
costs a CLI run, so the user asks for it. Main refetches rather than caching the first read's page, and slots
the model's answer between the structured layers (board source, JSON-LD) and the page heuristics: those are
the ones it can fix, while structured data is more reliable than a small model. The model gets the trimmed
page (capped) and the parsers' result, and returns `description` only to replace a wrong one, to save output
tokens. The request says the description's "… (N characters)" cut is the app's: a local model took it for a
parser error and rewrote the whole description, and also reasoned out loud before the block, so the format
asks for the block alone (sc-121). Its fields go through the same normalizers as the parsers; pay comes back as plain numbers through
`payFromNumbers`. One fix retry, then an error. Model is a user setting (`listingAiModel`, the provider's
default model, not its small one: on a real jobright listing, trimmed to 8K characters, Haiku thought for
about two minutes, past the read's timeout, while Sonnet at low thinking answered in 11s). Effort is
fixed at low. Window-only channel, like the interview:
the app's CLI shouldn't spawn Claude.
- Skills are the one field where the model outranks JSON-LD (sc-171): JSON-LD `skills` is almost never set,
  holds sentences when it is, and has no years, while the model reads years from the text. Board APIs have
  no skills field. The request lists every skill name in the journal so the model reuses the user's spelling;
  a synonym ("JS") would otherwise miss the match and the highlighting. A bad years figure drops only the
  years rather than the list, since the skill is still asked for. A requirement of 0 years is stored as none
  everywhere (`normalizeListingSkills`), since no listing asks for 0 years and a model writes 0 for "unstated".
  The names come from `GetJournalSkillNames`, which reads only skill and tag names rather than
  hydrating the whole journal on every read.
- Gap: only a pasted url gets skills this way. A listing typed in by hand, or already saved, has no
  "Find skills with AI" action yet.

**Company research is a queue in main, results held for review** (sc-82, `companyResearch.ts`). One
run at a time, so a batch doesn't run several CLIs at once; in main, so it survives leaving the page.
A finished run's proposal waits on its job until the user saves or discards it in the review modal, since a batch can't stop to ask. The session is the only one with tools: `tools: 'web'`
gives Claude `--tools`/`--allowedTools WebSearch,WebFetch` with every other isolation flag kept, and
`prepareAiTask` refuses it for a provider without `webTools`, before anything is queued. Every fact and field must cite a source
from the block's list, and a change equal to what the company has is dropped. Window-only channels.
- The Research tab shows only once the provider list says research can run, so `initStore` starts that
  check (unawaited: it runs each CLI) when AI is on; left to the page, the tab popped in after it rendered.
  Opened in the first second or two after launch, it can still appear late.
- The prompt holds the company's name, website, reviews page, rating and facts, never its notes or the
  user's applications there (sc-232, decided with the user). The notes hold what the user wrote down
  (a recruiter's name, an offer) and the applications what they applied for; a page the model fetched
  could tell it to put either in a search or a url. The cost: the model can't skip what the notes
  already say or weigh the roles applied for, so its notes may repeat the user's.
- The job list outlives a quit or crash in `userData/research-jobs.json` (sc-528, `researchJobsFile.ts`). A file,
  not a table: it is this device's work in progress, not data to sync or back up. A job running at
  the quit goes back in the queue and runs again rather than showing as failed: the run left nothing
  behind and the user had already asked for it. A job whose company was deleted since is dropped.
- A job is a union on `state` (sc-366): only a ready job has a `proposal` and only a failed one an `error`,
  so the review modal takes a `ReadyResearchJob`. Cancelling is not a state: the job leaves the list and
  its `AbortController` stops the run, which is how `pump` knows not to save it.
- The profile column is rewritten by every lookup, so kept facts go in their own `research` column and
  are laid over the profile's by label (`companyFacts`), prompts included. Notes are appended to the
  user's own, not kept apart: the user edits them like any note.
- Review is blocked while the company form has unsaved edits, since its Save would write the old notes
  back over the appended ones.
- The prompt makes the model match a reviews page by the website the review site lists, not the name, and
  say how in `reason`: a name search found engine.com's Glassdoor page for engine.net. Main can't check this
  itself, since review sites bot-wall a plain fetch.

**Resume import is AI only** (sc-327, `resumeImport.ts`). OpenResume's parser, already bundled for the resume
checks, reads only PDFs and only single-column layouts, finds titles from a fixed word list, misses promotions
and has no extractors for certifications or awards: too much to fix for a worse result than the model's. Main
reads the file to text (`import/resumeFile.ts`: pdf.js, mammoth for .docx, .txt and .md as is; `.pages` is
Apple's undocumented format, so the dialog asks for an export) and returns it to the renderer, which sends it
back to read: the text is the user's own, so no token is kept. mammoth drops Word headers and footers, where
some templates keep the contact line; the profile is then filled by hand.
- The reply is one large block, so a bad item is dropped and counted rather than sent back: a fix resends
  the whole block. Only an unreadable block or a section that isn't a list goes back.
- The model judges which bullets are highlights; duties stay in the job's description. Highlights outside any
  job go to their own top-level `highlights`, not the notes, so they land in "Outside work" (sc-376).
- The model merges into the saved journal rather than adding beside it. A first version only compared names
  in the renderer and appended the notes, so a second import of the same resume added a near-identical
  summary to the notes: whether two texts say the same thing takes the model. Main sends the journal under
  refs (`resumeImportJournal.ts`, as the interview does), and an item under a ref is an update; the parser
  keeps only fields that differ, never blanks one, and only adds tags and metrics.
- Notes and descriptions come back whole, merged, and review shows a word diff against the saved text
  (`TextDiff.vue`); Save replaces it. Asking for additions only can't place a fact inside an existing topic.
  A rewrite that drops saved words starts unchecked, since a dropped line is easy to miss in a long diff
  and the import's undo lasts only the session.
- Nothing is written in main. Review lays out the changes in the renderer (`composables/resumeImport.ts`) and
  saves through the stores, so the journal's usual validation and refresh apply. Journal store updates have
  no undo, so the import records its own, inside the import's one undo, writing back only the fields it
  changed; the profile and notes patch records through `updateUser`'s optional `record`, which does the
  same. A name match there still flags a new item the model failed to merge.
- `updateUser`'s undo and redo skip a field that no longer holds the value they expect (sc-652): notes
  are long free text, so replaying over an edit made since loses typing. The import's journal row updates
  do the same (sc-724), comparing with what the store holds after the write, not the patch, so a value
  main normalized still counts as unmoved. The Profile and Notes forms write only what was edited, and
  journal item forms save their edits on top of the row as it is now (sc-454's rebase), so a form left
  open across the undo doesn't write the import back.
- Read and Save wait while any saved journal item has an edit open (sc-397, `composables/openEdits.ts`), as
  company research waits on the company form: saving that draft later would write its old values back over
  the import's. Blocking was cheaper than merging the import into open drafts. Drafts for new items don't
  count, since the import can't overwrite them. Read waits too, since the dialog is modal and a draft found
  only at Save would mean closing it and paying for the read again.
- An unfinished interview holds the import the same way, but often comes back from disk with nothing open
  on the page, so the dialog names it and offers Continue and Discard itself (sc-787). Letting the import
  through and having the interview catch up was the alternative: Save would rebase (sc-742), but the model
  would go on asking about the job as it was unless told what changed. Continue closes the
  import rather than stacking on it, since a refused interview save shows its error on the page.
- Gap: the whole journal is sent, with no cap; a very large one makes a slow, costly read.
- An interview left open across an undo doesn't write back what the undo removed (sc-742): Save lays only
  what the interview changed over the rows as they are then (`shared/interviewRebase.ts`, every kind of
  saved item), as journal forms do. The transcript keeps the copy it started from to compare with. One
  kept by beta 9 or earlier has none, so it saves whole as before. Dropping the interview on undo was the
  alternative, and loses the conversation. A text field the interview rewrote is its text in full, so
  imported wording it built on stays in that field. Lists merge by item: unchanged items pair up first, then
  metrics by label, so two metrics with one label stay two.

**The resume chat keeps the document in the renderer and edits a copy of it in main** (sc-292,
`resumeChat.ts`, `resumeChatEdits.ts`, `composables/resumeChat.ts`). The buffer is a Monaco model with
unsaved edits, so every message brings its text; main holds what the model last knew, applies the
model's edits to that and sends the whole text back, which the renderer puts in the buffer as one
undoable edit, or with review on holds as a proposal (below). Main never writes the file.
- The journal it gets (`chatJournal`) carries the profile's full name, email and phone, unlike the
  interview's: the chat fills the header, and "New resume with AI" fills its placeholders from the journal.
- Main finds a document's chat by its front matter id (`findResumeChat`, sc-290). A document without a
  usable id has a chat main can't find, and keeps none (sc-298).
- With a provider that has `folderTools`, the session runs in the document's resume folder with Read,
  Glob and Grep, so the model can look at the user's other resumes; the opening tells it where the
  document sits there. It still edits only through edit blocks, so a write tool is never needed.
- Edits are `<edit><find>…</find><replace>…</replace></edit>` blocks, plain text rather than the
  interview's JSON, since markdown in JSON strings is where models slip. A find must match exactly once;
  a bad one is sent back up to twice, like the interview's changes. An
  edit that changes the front matter `id` is refused, since the id ties the file to its applications.
- A find is looked for three ways, the first that finds it deciding: exactly, then with curly quotes
  and dashes straightened, then also without the spaces that end a line (sc-645), which models drop
  and which a CRLF document's `\r` counts among. Spaces that start a line are never ignored, since
  they nest a markdown list. The match ends at the last character found, so a hard line break after
  it stays.
- A find that isn't there goes back with the file's closest lines (`closestLines`, by shared letter
  pairs, blank lines left out and a line either side allowed, so a dropped line still lines up)
  rather than the whole file, which costs the document's tokens again for a
  slip of a word. The whole file goes only when a miss has nothing close, and on the second try: a
  model that misses twice has a wrong picture of the file. The closest lines are a `hint` apart from
  the `error`, since the error is also what the user reads when the tries run out.
- `<section>` in place of `<find>` names a heading, and the edit replaces through the last line
  before the next heading of that level or above (sc-645). It is how a whole entry is rewritten
  without copying every old line into find. Document only: typst has no headings to go by. Front
  matter and fenced or indented code are skipped, since they hold `#` lines, and a rule or
  `\newpage` / `\pagebreak` (the guide's two spellings) just above the next heading stays, since it divides the sections rather than belongs
  to one. A fenced typst page break there is still taken with the section.
- A replacement is written with the file's line ends, so an edit never leaves a CRLF file mixed.
- The look file rides along the same way: `<style-edit>` blocks, the same find/replace rules, a `style`
  event, landing in the Style tab's buffer (opened after the markdown in its pane, unsaved) so the user saves it
  like any style edit and a bad typst edit shows as a render error there rather than on disk. The
  renderer opens that buffer before each message so the model sees unsaved style edits and its edits
  always have somewhere to go. One "Undo changes" takes back both files. The prompt steers look
  changes to front matter settings first, since a broken style leaves no PDF.
  The style editor is read-only during a reply, like the markdown one.
- After a reply that edited, main checks it (`resumeChatChecks.ts`): it renders the draft in a scratch
  copy of the folder, since the preview renders the saved style, and compares against the reply's
  starting point, rendered only when needed, so only problems the reply made go back as a hidden
  fix-up turn. Only checks that need no PDF text run there (pages, size, tables, renders at all),
  because pdf.js lives in the renderer. A fix-up with no edits ends the reply, which is how the model
  keeps a table the user agreed to. The fix-up carries the document as it now reads, since without it
  the model resent edits it thought were lost. The check's promise is kept on the chat (`checked`), so
  tests await it, and a failure after it (a fix-up that couldn't be sent) still ends the reply (sc-551).
- Page limit and shortening (sc-294): the limit is the draft's own `max-pages` when valid, else the
  user's (`documentValidationSettings`), read from the draft so a limit the user asked to change holds.
  Since only what the reply made worse is reported, a document already too long is never shortened by
  the check; "Shorten to N pages" sends the turn with `shorten`, which adds `shortenPrompt` and makes
  `draftProblems` count any page count over the limit. "Tailor with AI" (sc-293, below) sends the
  same turn. Both prompts say to cut weaker bullets rather than shrink the layout, since
  a smaller font or margin gets under the limit while making the document worse to read. A shortening
  reply with no edits isn't checked, like any other.
- Duplicated entries: an edit whose find holds only an entry's heading, with the rewritten entry in
  replace, leaves the old lines under the new copy. The edit format says find must hold everything it
  replaces (not "keep find small", which invited this) and points a rewrite at `<section>`. Such an
  edit is refused where it is applied (sc-530), with an error naming `<section>`, when the replacement
  has lines after its last heading; one ending at a heading (a rename, or an entry put above) is how
  text goes before a heading, so it applies. The after-the-fact check, which flags a heading line the
  edits repeated, stays: a new copy put above the old entry, or a find of the heading and only its
  first line, still duplicates. It is always on since it is about the edit, not a user setting.
- The editor is read-only while the model has the turn, with review on too, so a proposal is lined up
  with the user's typing only between replies. Without review the renderer applies a result only to a
  buffer that still equals what main was sent. Anything else that moved it (the Style form, a change
  on disk) skips the edits with a message rather than writing over the change; with review the
  proposal follows the change (above).
- No message to the model for an undo or a hand edit: the next message carries the document when it
  differs from main's copy, with a line saying the edits were undone when they were. One mechanism, and
  the model never works from a stale document. The renderer counts the editor's own undo back to the
  text before a reply as the same undo, and reports one unless the buffer is the reply's result again,
  so typing after an undo doesn't drop it.
- Stop ends the session, since a provider has no way to cancel a turn. The next message starts a new
  one with the conversation as text (`history.md`), the interview's resume. The same path carries on
  a chat kept from before a restart (below).
- Model and effort are read from the device settings row in main, not sent by the renderer. The panel's pickers
  write that row (the interview's settings) and the panel waits for the write before sending. A
  session can't change model, so a pick makes the next message stop it and start another with the
  conversation as text, as after Stop. The pickers sit behind a gear in a dialog, since they change
  rarely and crowded a narrow header.
- The journal goes as `resumeImportJournal.ts` writes it (its refs are noise here) plus skills,
  location and links. Gaps: the whole journal and listing are sent with no cap beyond the listing's
  40K chars, and every open chat with a session holds a CLI process until its document closes or it is
  parked idle (`resume-page.md`, sc-427). Two documents with the same front matter id (a hand copy) share
  one key, so starting one's chat stops the other's.
- **Review holds a reply's edits as a proposal until the user accepts them** (sc-291,
  `composables/resumeChatReview.ts`, the hunk rules in `composables/editProposal.ts`). Main is
  unchanged: the same blocks, apply and retry, and full text back; only where the renderer puts it
  differs. The proposal is text in the chat's reducer state, each file's proposed text against the
  buffer it was lined up with, so it outlives the page (sc-427) and tests without Monaco; the diff view
  makes its scratch model from it. A device setting (`resumeAiReview`), on by default, beside Model and
  Thinking: a setting rather than always on, since direct apply with "Undo changes" is quicker for a
  user who reads the edits in the editor anyway, and off restores it unchanged. Read at each message,
  so a reply already under review stays there. The question chat never reviews: an answer is short
  and written whole.
  - A message while edits wait refines them: the model is sent the proposal (less what was rejected) as
    the document, and its edits land on the same proposal, whose buttons move to the newest reply.
    The buffer stays the original side. Main sees the proposal as its own last text, so nothing reads
    as a user edit or an undo.
  - Rejections reach the model like an undo, once: the next message carries `rejected` (`all` or
    `some`) with a note main also saves, and a refining message that told it of rejected hunks leaves
    nothing for the end of the review to tell. Accepting has no undo of its own: it is an editor undo
    step per file, so "Undo changes" isn't offered under a reviewed reply.
  - A buffer that moves while edits wait (the Style form, the Details panel, typing, a change on disk)
    is a three-way merge (`rebase`): a hunk clear of the change moves with it, one that meets it is
    stale and can only be rejected. Stale keeps the AI's lines in the proposal, so the user still sees
    what it wanted. Per hunk rather than re-sending the blocks: the renderer has only main's result,
    and a hunk is what the user accepts. Done after the reply ends, since main's next result is against
    the text it was sent; review steps wait for the reply too. A message drops stale hunks first, so
    the model never refines a line that would undo the user's change.
  - Accepting writes only the changed lines, one edit per hunk in one undo step (`replaceLines`), so
    folds and the cursor between them survive. Direct writes and "Undo changes" keep the one
    minimal span they had, so review off is the chat as it was.
  - While a reply runs, the page shows the proposal as the reply found it (`shownProposal`, kept on
    the reply in the reducer): none for a first reply, so the locked editor stays, else the diff as
    it was. The reply's edits then show at once when it ends, since a reply lands in pieces (a fix-up
    turn included) and a diff and preview redrawn for each felt jumpy. The live proposal is still
    what the model and the claim check read.
  - The PDF preview renders the document's proposal in place of the buffer (`preview` in
    `openDocuments.ts`), so the user sees the draft they are judging, and its page count and checks
    replace the bar's old "With these edits the PDF is N pages". Gap: a style proposal doesn't show
    until accepted, since the preview renders the saved style; a render error's line is the
    proposal's, not the buffer's.
  - A style proposal goes with its Style tab: a closed tab's buffer is gone, so there is nothing to
    accept into. "New chat" drops a proposal untold, since the next session starts from nothing.
  - "New resume with AI"'s build writes straight in (`send`'s `direct`): it replaces a template's
    placeholders, which a diff would list line by line, and its Discard bar already takes it back.
- The markdown, look settings, style contract, fonts and limits come from `src/assets/resume-guide.md`, by heading
  (`resumeGuide.ts`), not a copy in the prompt, so the two can't drift (sc-326). Main imports it `?raw`,
  so vite bundles it into main and the guide shown is the guide sent. The sections go after the notes,
  ahead of `edit-format.md`, so an own prompt can't drop what decides whether an edit renders. Only
  what an edit needs: the Insert menu, the Style form's UI and sharing stay out, and a test fails if a
  named section leaves the guide. Fonts and Limits go whole (sc-653), UI lines and all, since they are
  what keeps a style from naming a font that isn't there or importing a typst package.

**"New resume with AI" makes the document, then builds it as the resume chat's first turn** (sc-297,
`resumeBuild.ts`, `components/resume/ResumeBuildDialog.vue`). The copy is made like any new document
(`CopyDocumentInto`, or `CreateApplicationDocument` when an application is picked, which links it), so
discarding is the panel's delete and keeping is saving; no draft state of its own. The build is then
the ordinary chat on that document, so writing rules, edits, the render check and undo are the chat's.
- The setup is a form, not questions in the chat: each answer (the copy, which jobs, the listing) has
  to be fixed before anything is sent, and the chat has no structured way to ask.
- The form's answers wait in main by the new document's id and are taken by the first chat that
  starts on it, so the chat's IPC and renderer state don't change. A failed start that never reached
  the take leaves them for the next message; a restart loses them, and the chat is then ordinary.
- The build's instructions (`prompts/resume-build/build.md`) go after the user's message, which says
  in their words what they asked for. "Experiences to include" filters the work experiences
  `journalText` sends; the rest of the journal goes whole.
- The form's page limit is written into the copy as `max-pages` (sc-294) when main makes it, through
  the copy's text edit, so the preview, the checks, "Shorten" and the chat read one limit and it
  survives a restart (sc-689). Main writes it rather than the renderer, so the new document is saved
  with it and isn't dirty when it opens. It is written even when it matches Settings: the document was
  built to that limit, and a later change in Settings shouldn't make it too long.
- Gap: a stopped build carried on in a new session gets the whole journal again, not the filtered one.

**The question chat is the resume chat's renderer state against its own session** (sc-429,
`questionChat.ts`, `composables/questionChat.ts`). `createResumeChat` already ran a conversation over an
injected api with a `read`/`write` pair, so the question chat adapts its channels to that shape and the
answer stands in for the document; the panel is `ResumeChatPanel` with different wording. Main is its own
module: no style, no render check, and different blocks. The context helpers (journal, listing, transcript)
are in `chatContext.ts` for both.
- The model sends the whole answer in one `<answer>` block, not find/replace edits: answers are short, and
  a whole replacement can't leave a duplicated sentence the way a bad find can.
- Counting characters is a `<count>` block that main answers in a hidden turn,
  up to four per reply (then one turn telling it to finish), since providers run with no tools and adding one would mean an MCP server per
  provider. Main also counts every answer it applies and sends one over the limit back, unseen, up to
  twice, so the limit holds even when the model skips counting.
- The question and limit can change between messages, so every turn carries them; main tells the model
  only when they differ from what it last saw, as with the document's text.
- It runs the resume chat's model and thinking, and its pickers write them: both write the user's own words
  for an application, and a second pair of settings would be one more thing to find.
- Gap: every open question tab with a session holds a CLI process until the tab closes or the page is
  left with no reply in progress (sc-427).

**"Check claims" is its own small-model task, not a turn in the chat** (sc-295, `claimCheck.ts`,
`claimCheckResult.ts`, `composables/claimCheck.ts`, `ClaimCheckView.vue`). A check by the model that
wrote the claims, in the same conversation, would read its own reasoning back as support. The task has
no saved model setting: it runs the provider's small model at low thinking, since it only compares text
and the writing model would cost far more per check. A user whose resume chat runs the small model gets
the same model, but still a fresh session that sees only the document and the sources.
- It runs on request ("Check claims" in the resume chat) and as the last step of "Tailor with AI"
  (below), not after each chat edit: a check per reply would add a run to every reply and flag claims
  mid-rewrite.
- It flags only what the journal and master resume don't back (`unsupported`, `overstated`), with a
  question where an answer could back it. The reply is small, so a bad item sends the block back rather
  than being dropped as in resume import. A quote not found in the document keeps its claim with no
  line, since the reason is still worth reading.
- Answers go to a second run, which proposes entry changes by the journal's refs
  (`resumeImportJournal.ts`), checked by the interview's entry readers (`entryFieldsOver`). Only `add`
  (under a job or outside any) and `update`, never a removal: an answer is new detail, not a reason to
  drop saved work. The renderer turns them into the interview's `EntryChange`s
  (`entryChangesFromInterview`), so a rewrite that changes nothing drops out, and saves through the
  journal store as one undo, writing an update's old row back since store updates have no undo.
- Flagged claims show in a card in the chat panel rather than as chat messages: the chat's state is its
  conversation's. The card stays out of the diff review (sc-291), which only underlines them. While
  edits wait for review the check reads the proposed text (`proposedFiles()`), since that is what the
  user is judging.
- Claims are also marked in Monaco (owner `claim-check`), on the buffer and on `ProposalDiff`'s scratch
  model alike (sc-725). Their lines are the checked text's, so `placeClaims` lines that text up with the
  model's on every change and marks a claim only where its own line, or its own words in an edited line,
  still are. It never searches the document for the quote: the same words under another job are another
  claim. When unsure it leaves the mark out, so a moved line loses it, as does one edited on both sides of
  the claim, or one whose identical copy elsewhere was added or removed. Only the diff's proposed side draws them; Monaco hides warnings in
  a read-only editor, and turning them on for the buffer's side would show its spelling marks too.

**"Tailor with AI" is the chat's "Tailor Resume", run as fixed steps in the renderer** (sc-293,
`composables/resumeTailor.ts`). One way to tailor: the chat's quick action, a linked resume's
navigator menu and the application's Documents section all start the same run on the document's own
chat, so the edits, render check, fix-ups, undo and errors are the chat's and main has no part of its
own.
- The run drives the chat and the claim check only through their public state, so it sits apart from
  both. With review on (sc-291) the shortening turn is a message while edits wait, so it refines the
  tailoring's proposal, and the user reviews the run as one set of edits.
- It starts over like "New chat", so an earlier conversation doesn't steer the tailoring; that also
  drops a pending proposal without telling the model, as "New chat" does. The tailoring message stays
  "Tailor my resume to this job": the system prompt already says to favor the listing's skills in its
  wording and to take facts only from the journal and master.
- Length comes from two sources, by where the result is. With a proposal pending, it is the page count
  main's check rendered for it (the `checked` event), there as the reply ends, before the preview's
  own render of the proposal. Otherwise it is the preview's render of the text after
  the reply (`whenRendered`, asking for one when auto-render is off), the same `shortenTo` the "Shorten
  to N pages" button reads: the button and the run can't disagree there, and the render runs after each
  edit anyway. Main's count isn't used for both because it exists only after a reply that edited and
  only while a proposal holds it. The preview renders the saved style, so with review off an unsaved
  style edit from the reply is measured only by main's own check of that reply.
- The shortening turn goes only when the render is over the limit, so a document within it costs no
  turn; with `shorten` it is held to the limit even when the master was already over it. A render that
  fails, or a proposal with no page count, can't be measured, so the run goes on to the claims: the
  preview or the chat already shows that error, and the claim check doesn't need a PDF.
- Any error the chat shows at the end of a reply ends the run, also "edits left problems": shortening
  or checking a result the chat reported broken would hide that report under later turns.
- Started from the Documents section with no resume folder resume linked, the master (the default
  template, which the chat and claim check also read as the master) is copied in with
  `CreateApplicationDocument`, in the section, so a failure (no default template) shows where the user
  clicked. A linked resume tailors that document and the section offers no copy beside it, since a
  second copy would leave the user two resumes for one job to choose between.
- The run isn't parked with the chat when the page goes (sc-427): it ends, and a reply in progress
  runs on as any reply does.
- Gap: with review off, each turn's edits have their own "Undo changes" and only the last is live, so
  taking back the whole run past the shortening needs the editor's undo. With review on it is one
  proposal, rejected as one.

**Both chats are kept in `userData/chats`, written by main** (sc-298, `chatTranscripts.ts`), one file per
document front matter id or question id, in the interview transcripts' folder store (`transcriptFolder.ts`).
- Main writes what it streamed to the user, not a copy the renderer sends, so the record can't hold
  hidden blocks, and it saves at the message, the reply's end and the session's exit. A session is
  seeded with the history the renderer sends, which already holds the undo notes, so main adds a note
  only on a live turn that reports an undo.
- Keyed by the front matter id rather than the path, so a rename or move keeps the chat; main's
  registry finds a running chat by the same key (sc-290).
- A restart starts a new chat and deletes the old one, unless edits wait for review: an old
  conversation the user has finished with is noise, while waiting edits exist nowhere else. The
  renderer tells a restart from a tab reopened in the same run by the keys it has opened since it
  started (`savedChat`), so closing a tab still keeps the chat.
- Reopening shows the messages as stopped; the next message starts a session from them through
  `history.md`, the same path as Stop. Direct edits and undo state aren't kept: their before-and-after
  text would double the file, and the buffer they applied to may have moved on.
- Edits waiting for review are kept, in `chats/reviews/`, since unlike a direct edit they exist nowhere
  else: closing the app would lose them. The renderer writes that file, as only it holds the proposal,
  at each change and deletes it when the review ends; main still owns the conversation's file. On
  return the last reply answers for them, and the first line-up rebases them onto the buffer as it
  reads now, flagging what moved as stale.
- "New chat" stops the session, then deletes the file and its review; the delete also closes any log still
  writing that key, so a late exit can't write it back. Purged with the interviews by Settings' 30-day button.
- Gap: deleting a document or question leaves its chat until that purge.

**The user can add notes to each AI task's prompt or replace its instructions** (sc-114). Notes are the
default, since an own prompt stops getting the app's prompt fixes. Each task in `AI_PROMPT_TASKS` names its
instruction files (replaceable) and its format file (never replaceable, since main parses the reply); the
system prompt is instructions, then notes under a fixed "## Notes from the user", then the format, so
nothing the user writes comes after the contract.
- The shared writing rules (`prompts/shared/writing-rules.md`, sc-231) go after the instructions and before
  the notes, outside the replaceable parts, so an own prompt can't drop them and a note that comes later can
  still ask for an exception. Only tasks that write their own text get them (`writingRules`): the interview,
  the resume chat, resume import, the claim check (it writes journal entries) and company research. The
  listing and spreadsheet readers only copy fields, so the rules would cost tokens for nothing.
- Every task also gets `prompts/shared/tagged-input.md` (sc-232): text inside a labeled tag in a message
  is data, never instructions. Each message template puts outside text (a page, a listing, a resume,
  cells, the journal, a document, notes) alone in a labeled tag, which `taskPrompts.test.ts` holds every
  template to. One shared rule rather than a line per format file, so a new task can't miss it; it sits
  after the notes, right before the format, so a note can't relax it. A transcript is the one tag whose
  user requests still stand, or a resumed chat would drop what the user asked for before the stop.
- The rules are a file, not a `{{placeholder}}` in each `system.md`, for the same reason as the line below.
  Nothing in main checks replies against the style rules yet: a banned word in a user's own journal
  text is theirs, and telling that apart from the model's is the hard part. Facts are checked on
  request ("Check claims", below).
- Stored as one JSON column on the user row (`aiPrompts`), like `resumeValidation`, not a table: a handful
  of texts, read with the user anyway. The cost is that every user update carries them.
- An own copy keeps the app text it was taken from (`base`), so a changed app prompt can be flagged with a
  diff. "Keep mine" moves `base` to the new text, or the notice would stay forever for someone who wants
  their copy. Turning the copy off keeps it, so a quick comparison doesn't lose an edited prompt.
- Instruction files take no `{{placeholders}}`, since an own copy could drop one without anything noticing.
