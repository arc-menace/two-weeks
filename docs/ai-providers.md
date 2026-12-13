# AI providers: what each can do

Research for sc-123, checked 2026-11 against vendor docs; the provider stories (sc-121, sc-122, sc-394, sc-395)
confirm details against the installed versions. How a provider plugs in is in `ai.md`.

## What this changes

- **Gemini CLI is out of 1.0.** Since 2026-06-18 it no longer serves free, AI Pro or Ultra accounts; only Code
  Assist Standard/Enterprise licences and paid Gemini API keys. Personal accounts moved to Antigravity (`agy`),
  which already ships (sc-285), and paid keys belong to the API-keys provider.
- **Codex should run as `codex app-server`, not `codex exec`.** `exec` does one turn per process; app-server keeps a
  thread for many turns over stdio, as `claude -p` does.
- **Ollama is viable but must send `options.num_ctx`.** Its default context is 4K tokens below 24 GiB of VRAM,
  whatever the model supports, and an overlong prompt is cut, not refused. 32K covers every feature ("Read with AI"
  sends up to ~30K tokens). Unlike Apple's model (`ai.md`), this is a request setting, not a model limit:
  qwen3:30b-a3b holds 262K.
- **API keys share one stateless HTTP session** with Ollama: the app keeps the history and resends it each turn.
- **Never touch a CLI's credentials.** Anthropic forbids third-party apps that offer Claude.ai login or hold Claude
  credentials. The user signs in to the unmodified CLI themselves; we read status and may start the CLI's own
  login for them (sc-391). The sign-in page is the vendor's, and the tokens stay with the CLI.

## Claude Code CLI (shipping)

| Question | Finding |
| :- | :- |
| Install, sign-in | `claude --version`; `claude auth status --json` prints `loggedIn` and exits 0 when signed in, 1 when not (in use). `claude auth login` works with no terminal: it opens the browser, prints the url and reads a pasted `code#state` from stdin; a bad code exits 1 with "status code 400" (sc-391) |
| Streaming, turns | `-p --input-format stream-json --output-format stream-json --verbose --include-partial-messages`: one process, many turns (in use) |
| Tool-free, no config | In use (see `ai.md`), plus `--no-session-persistence`. `--safe-mode` (keeps auth and models, drops CLAUDE.md, skills, plugins, hooks, MCP) and `--restricted` (v2.1.248+, loads only managed settings and `--settings`) could replace part of the flag list. Not `--bare`: it keeps Bash and file tools. Web only: `--tools`/`--allowedTools WebSearch,WebFetch` (in use) |
| Folder tools (sc-290) | `--tools Read,Glob,Grep` with the folder as cwd and no `--allowedTools` (in use). Tried on 2.1.335 in `-p`: Read, Glob and Grep inside the cwd need no permission; an absolute path, `../` or a symlink out (file or folder) asks, and with no one to answer is denied ("Claude requested permissions to read from …, but you haven't granted it yet", listed in `permission_denials`); Grep doesn't follow symlinks. A bare `Read` allow rule would lift that, so none is passed, and `--setting-sources ''` keeps the user's own allow rules out; managed settings still apply. `--restricted` also "confines the file tools to the working directories" but needs a newer CLI |
| Models, effort | No list command; aliases `haiku`, `sonnet`, `opus`, `fable` run each family's latest. `--effort low\|medium\|high\|xhigh\|max`, depending on the model |
| Errors (sc-229) | `result` with `is_error`; auth: `authentication_error`, 401, "not logged in", "Failed to authenticate: OAuth session expired and could not be refreshed" (mapped). Still to map: subscription usage-limit and overloaded messages |
| Terms | Allowed: the user signs in to the unmodified binary with their own plan or key. Not allowed: offering Claude.ai login, routing requests through the user's plan credentials, or storing their tokens. Pro/Max limits assume "ordinary, individual usage". We may say the app "runs Claude Code" in plain text, but not use the name or logo as our own |

## Codex CLI (shipping, sc-122)

Built against the documented protocol without a real install to try; rows marked unverified need one.

| Question | Finding |
| :- | :- |
| Install, sign-in | `codex --version`. app-server `account/read` returns `null`, `apiKey` or `chatgpt` (with `planType`); `account/updated` reports changes |
| Streaming, turns | `codex app-server`: JSONL JSON-RPC over stdio. `initialize`, then `initialized`, `thread/start` (model, cwd, approvalPolicy, sandbox), then one `turn/start` per user message. Events: `item/agentMessage/delta`, `item/completed`, `turn/completed` (`completed\|interrupted\|failed`), `thread/tokenUsage/updated`. `codex app-server generate-ts` emits types for the installed version. `codex exec --json` does one turn per process, with `exec resume <id>` for the next |
| Tool-free, no config | No documented "no tools" switch. Pieces: sandbox `read-only` (thread/start; `readOnly` is the turn-level policy's spelling), approvalPolicy `never`, `features.shell_tool=false`, `web_search` disabled, `features.apps=false`, `skills.bundled.enabled=false`, `history.persistence=none`, and `model_instructions_file` for the system prompt (it replaces the built-in instructions). An empty cwd avoids AGENTS.md; `--skip-git-repo-check` lets a non-repo cwd run. In use (`ai.md`), with `features.view_image` and `features.goals` off too and server requests refused. `--ignore-user-config` and `--ignore-rules` aren't app-server flags (0.166 exits on them). Tried on 0.166: `apply_patch`, a clock and MCP resource reads remain |
| Web only | Plausible: shell off and `web_search = "live"`. Enabled behind "Allow web search" (`webTools`, not `webToolsOnly`); tried on 0.166: it searched, and had no shell or file reads |
| Models, effort | `model/list` returns id, displayName, `supportedReasoningEfforts`, `defaultReasoningEffort`, isDefault. Effort is `effort` on `turn/start` (`model_reasoning_effort` in config): minimal to xhigh, with max/ultra on some models |
| Errors (sc-229) | `turn/completed` with `failed` and a `codexErrorInfo` kind; JSON-RPC `-32001` means overloaded; ChatGPT plan usage limits. Mapped (`ai.md`); the app doesn't retry an overload itself, it asks the user to wait |
| Terms | OpenAI: local or open-source apps using app-server auth "can continue"; it "has never been permitted for commercial or hosted services", and they recommend "Sign in with ChatGPT". Set `clientInfo.name`. Recheck if two weeks is ever sold |

## GitHub Copilot CLI (sc-394, shipping)

| Question | Finding |
| :- | :- |
| Install, sign-in | `copilot --version` prints "GitHub Copilot CLI 1.0.121.". npm (`@github/copilot`, a node script), Homebrew, WinGet or the install script. `copilot login`; tokens from `COPILOT_GITHUB_TOKEN`/`GH_TOKEN`/`GITHUB_TOKEN` or the keychain. No status command; ACP's `initialize` lists `copilot login` as a terminal auth method |
| Streaming, turns | `copilot --acp` (stdio, NDJSON JSON-RPC) holds a multi-turn session (in use, see `ai.md`). `-p --output-format json` is one turn per run |
| Tool-free, no config | An agent's `tools: []` leaves `skill` and `sql`; adding `--available-tools=` leaves none (tried). `COPILOT_HOME` in the scratch folder isolates history, memory, plugins, MCP config and agents, and the keychain login still works. Also `--no-custom-instructions`, `--disable-builtin-mcps`, `--no-ask-user` |
| Models, effort | No list command, in the CLI or ACP (`/model` answers "only available in the interactive CLI"). `--model auto` lets Copilot pick; plans without model choice refuse any other model ("only Auto mode is available on your plan"). `--reasoning-effort` (`none` to `max`) fails the session on `auto`: "Reasoning effort is not supported when using the \"auto\" model". So Auto only, no effort (decided with the user) |
| Usage, context | The `session/prompt` response carries `usage` (`inputTokens`, cache included, and `outputTokens`). A tool-free turn sends ~3.4K tokens of Copilot's own prompt. `usage_update` reported windows of 272K and 922K as Auto picked different models, so `maxContextTokens` is set lower, at 128K, in case Auto picks a smaller one |
| Plans | Signed in on a plan with Auto only, ACP works end to end. Which plans allow model choice isn't stated |
| Gaps | The signed-out error text wasn't seen (a bogus `COPILOT_GITHUB_TOKEN` was ignored for the keychain login), so `describeError` matches broad auth wording. ACP is a public preview |

## Gemini CLI (sc-240, closed)

| Question | Finding |
| :- | :- |
| Who can use it | Code Assist Standard/Enterprise licences and paid Gemini or Agent Platform API keys only, since 2026-06-18 |
| Streaming, turns | `-p` with `--output-format stream-json` (`init`, `message`, `tool_use`, `tool_result`, `error`, `result` with per-model usage): one turn per process, `--resume` for the next. No stream-json input. `--acp` (Agent Client Protocol over stdio) holds a multi-turn session |
| Exit codes | 0 ok, 1 API error, 42 input error, 53 turn limit |
| Verdict | Not worth a provider: the job seekers it still serves are covered by `agy` or a Gemini API key |

## Ollama and OpenAI-compatible servers (sc-121)

| Question | Finding |
| :- | :- |
| Install, detect | `GET /api/version` answers; `/api/tags` lists installed models; `/api/show` gives a model's capabilities and accepted `think` values. LM Studio and llama.cpp speak `/v1/chat/completions` |
| Streaming, turns | `POST /api/chat`, NDJSON; the last chunk has `done: true` and `prompt_eval_count`/`eval_count` (tokens in and out). Stateless: the app resends the history |
| Tool-free, web | No tools unless sent, so tool-free comes free. No web search |
| Models, effort | Models from `/api/tags`. Effort maps to `think` (`true`/`false`, or a model-specific string such as `"low"` that `/api/show` lists); hide it where a model has none |
| Context | The default is 4K below 24 GiB of VRAM, 32K up to 48 GiB, 256K above. Send `options.num_ctx` per request; Ollama suggests at least 64K for agent work. A large context needs memory, so say so in the model picker |
| Errors | Connection refused (not running), 404 model not pulled, out of memory on load; a long first-token wait while loading (sc-230) |
| Tried | 2026-11-14, "Read with AI" on a LinkedIn listing, qwen3:30b-a3b Q4_K_M, 12 GB GPU, `num_ctx` 32768, `think: false`. Valid block on the first try, fields correct, and it added skills the parsers missed. 209s total: 40s cold load, 3.3K prompt tokens in 3s, then 6.9K output tokens at 41 tok/s. Over listingParse's 120s timeout even when warm. A rerun (10.4K tokens, 295s) showed why: with `think: false` it still reasoned out loud in the reply (84% of it, before the block), and it took the prompt's own preview cut of the description for a parser error and rewrote the whole description |
| Terms | Ollama is MIT. Each model has its own licence (Llama, Gemma and so on); personal use is fine |
| Shipped (sc-121) | One "Local model" provider for both kinds, told apart by which of `/api/version` and `/v1/models` answers. OpenAI-compatible servers get no `num_ctx` (LM Studio sets context when it loads a model) and no effort. `/api/show` doesn't list accepted `think` values, only a `thinking` capability, so gpt-oss (its family) gets a level and the others true/false |

## API keys (Anthropic, OpenAI, Gemini; sc-395)

| Question | Finding |
| :- | :- |
| Detect | A key is "found" when its list-models call succeeds: Anthropic `GET /v1/models` (with `max_input_tokens`), OpenAI `GET /v1/models`, Gemini `models.list` |
| Streaming, turns | SSE, stateless; the app keeps the history. Anthropic `/v1/messages` (`content_block_delta`, usage on `message_delta`); OpenAI Responses API with `store: false` (`response.output_text.delta`, `response.completed`); Gemini `streamGenerateContent?alt=sse` |
| Tool-free, web | No tools unless sent. Web as server tools: Anthropic `web_search`/`web_fetch`, OpenAI `web_search`, Gemini `google_search` grounding. That would bring company research to API-key users |
| Effort | Anthropic `output_config.effort` (`low` to `max`); OpenAI `reasoning.effort`; Gemini `thinkingConfig.thinkingLevel` |
| Errors | 401 bad key; 429 rate limit vs OpenAI `insufficient_quota` (out of credit, so retrying won't help); Anthropic 529 `overloaded_error` and a "credit balance" 400; Gemini `RESOURCE_EXHAUSTED` |
| Storage | Keys go in Electron `safeStorage`, are kept in main, and never reach the renderer or a backup |
| Terms | The user's own key, billed to them: allowed by all three. Gemini's free tier lets Google use prompts to improve its products; warn about this, since journal and resume text is personal |

## Extras

- **Microsoft Copilot (Microsoft 365 Personal/Family): no.** No CLI or API reaches a personal subscription. Graph's
  Copilot APIs need a commercial Microsoft 365 Copilot licence.
- **Cursor CLI: no.** It needs a Cursor subscription, has no locked-down tool-free mode (an open forum request) and
  has reported `-p` hangs. Its models come from vendors users can already reach through Claude, Codex or a key.
- **Aider: no.** A Python pair programmer that edits files with the user's API keys; the API-keys provider uses the
  same keys with no install and no file tools.
- **Apple Intelligence: no.** Its context is too small; see `ai.md`.
