# Agent Mode — layer rules

Strict imports, enforced by `eslint-plugin-boundaries` with rules built from the
root `architecture.json` (see `eslint.architecture.mjs`). That file names the box
each folder below belongs to and the boxes it may import; when this page and that
file disagree, the file wins.

1. **`session/`** — **the contract layer.** Hosts the
   backend-agnostic session, message store, UI-state bridge,
   persistence manager.
2. **`acp/`** — the generic ACP runtime (subprocess, JSON-RPC connection,
   vault-backed ACP client, JSON-RPC stream tap) —
   the only place that touches `@agentclientprotocol/sdk`. **All ACP knowledge is confined here.**
3. **`sdk/`** — in-process SDK adapters that implement
   `BackendProcess` directly. Today
   this hosts the Claude Agent SDK driver. **Does not import `acp/` or `@agentclientprotocol/sdk`** —
   `acp/` and `sdk/` are siblings, and the SDK adapter speaks the
   session domain natively.
4. **`backends/<id>/`** — one backend per folder. Exports a
   `BackendDescriptor` whose `createBackendProcess` returns a finished
   `BackendProcess`.
5. **`backends/registry.ts`** — the only place that names every
   backend.
6. **`ui/`** — backend-agnostic React UI. — permission modals, model pickers, and
   trail rendering all read session-domain types;
7. **`skills/`** — canonical-store discovery, symlink lifecycle, reconciliation,
   and the Skills settings UI.
8. **`apps/obsidian/src/miyo/agentMode/`** — Miyo's pieces of the agent trail.
9. **`apps/obsidian/src/connectors/agentMode/`** — Connectors' pieces of the chat: the
   `suggest_connector` tool, its chat state and extension, and its card slot.
10. **`navigator/`** — Copilot Navigator, the sessions sidebar: its view,
    components, hooks, and stories. Code whose purpose
    is the Navigator belongs here; generic helpers it uses belong in shared
    modules even when the Navigator is their only caller.
11. **`apps/obsidian/src/agents/agentMode/`** — Custom agents' pieces of the chat: the
    lines that show a rule an agent saved to its memory, the tool card
    kind that puts them in place of the edit that wrote it, the message row
    kinds that draw a relayed reply and saved rules in the pane, the tab face
    that shows a teammate's face and dots a chat its asked teammate waits on,
    the tools an agent calls (`ask_teammate`, `draft_teammate`), and the
    draft card.
12. **`apps/obsidian/src/projects/ui/` and `apps/obsidian/src/projects/hooks/`** — the Projects feature's
    UI and hooks: the project home and its Files tab, the project header and
    popover, and the create and edit forms.

## Why two adapters under one session

The contract lives in `session/types.ts` (`BackendProcess`,
`BackendDescriptor`, the full session-domain type set; the plain data
types among them come from `@copilot/protocol/...`) and
`session/errors.ts` (`MethodUnsupportedError`). `acp/AcpBackendProcess`
wraps a JSON-RPC subprocess and translates ACP wire ↔ session-domain
at its public boundary (via `acp/wireTranslate.ts`);
`sdk/ClaudeSdkBackendProcess` wraps an in-process async generator and
emits session-domain events natively. Both produce the same
`SessionEvent` stream and `BackendState`, so `AgentSession` stays
oblivious. Crucially, **neither adapter imports the other**,
`session/` doesn't import either, and `@agentclientprotocol/sdk`
imports outside `acp/` are blocked by lint
(`no-restricted-imports`).

## Adding a new backend

Pick a track based on what the agent gives you:

- **Subprocess track** (codex, opencode) — the agent speaks ACP
  over stdio. Implement `AcpBackend` in `Backend.ts` and have the
  descriptor's `createBackendProcess(args)` call
  `simpleBinaryBackendProcess(args, new <Id>Backend())` from
  `backends/shared/simpleBinaryBackend.ts`. The helper wraps the
  spawn descriptor in `AcpBackendProcess` for you.
- **In-process / SDK track** (claude) — the agent ships an
  in-process SDK. Put the `BackendProcess` implementation in `sdk/`
  if any logic is reusable (translator, debug tap) and
  have the descriptor's `createBackendProcess(args)` construct it
  directly.

Then in either case:

1. Create `backends/<id>/` with:
   - `descriptor.ts` — `export const <Id>BackendDescriptor: BackendDescriptor = {…}`
   - any backend-specific UI (install modal, settings panel,
     permission modal) co-located here
   - `Backend.ts` (subprocess track only)
2. Import the descriptor directly from `descriptor.ts` and add it to
   `backends/registry.ts`.
3. Settings: store backend-specific config under `agentMode.backends.<id>`
   (extend `CopilotSettings.agentMode.backends` in `apps/obsidian/src/settings/model.ts`).
4. Never import the plugin class (`@/main`). The descriptor's methods and
   settings panel take what they read as explicit parameters (the Obsidian
   `app`, the plugin `manifest`), and `createBackendProcess(args)` receives
   `BackendStartArgs`.
5. Done. **No edits to `acp/`, `session/`, `sdk/`, or `ui/` should be
   required.** If you need one, the boundary is leaking — extend the
   descriptor surface instead.

## Adding a new layer

1. Create `apps/obsidian/src/agentMode/<layer>/`.
2. Add the folder to a box in the root `architecture.json`, or add a box and
   its row under `edges`.
3. Re-export from `apps/obsidian/src/agentMode/index.ts` if it should be visible to
   plugin host code.
4. Update this doc.

## What lives where (cheatsheet)

- "Backend-agnostic contract — `BackendProcess`, `BackendDescriptor`,
  the session-domain types, `MethodUnsupportedError`, debug sink,
  `translateBackendState` helper" → `session/`
- "Plain, serializable chat data a chat UI also reads (message parts, tool
  calls, permission and question prompts, tasks, usage, plan, scope, model
  and mode state)" → `packages/protocol/src/`, imported as
  `@copilot/protocol/...`; no `Error`, `AbortSignal`, `Map`/`Set`,
  functions or class instances in those types
- "A new kind of change to a chat's messages" → a `TranscriptOp` in
  `packages/protocol/src/transcript.ts`, applied by the pure
  `applyTranscriptOp`, which never reads a clock or random source; whether
  a change happens is decided in `session/` (`AgentSession` and its
  helpers), and `session/AgentMessageStore.ts` builds the op with the
  host's ids and times and commits it. A feature's own message fields
  change through `patchExtension`, never a feature-named op
- "The chat protocol: frames, a chat's state, the host-wide state (the
  picker catalog and the tab set), a connection's own view (the chat it
  shows and its project), the ops that change them, the client replica
  (`SessionClient`) and the plain-data check" → `packages/protocol/src/`
  (`frames.ts`, `commands.ts`, `session.ts`, `host.ts`, `pickerCatalog.ts`,
  `tabs.ts`, `view.ts`, `client.ts`, `plainData.ts`)
- "Turning a chat's changes and host-wide changes into numbered ops, building
  the picker catalog from settings and descriptors, and the in-process
  transport to the desktop panel's client" → `session/host/`; a value that
  is not plain data (a `TFile` note, an `AbortSignal`, a `Map`) becomes
  plain there (a note becomes a `NoteRef`), and the chat's own messages keep
  their shape
- "What a chat UI shows about a tool call that needs host data (its display
  label, its target path relative to the vault)" → a field on the tool part
  (`label`, `targetPath`), filled when `session/messageParts.ts` builds or
  updates the part; a tool name's label comes from the composition
  (`labelCopilotTool`). A pure helper the UI and the host share (such as
  `diffTargetPaths` or `lastOutputLine`) → `packages/protocol/src/`
- "A new piece of chat state a chat UI shows" → a slice of `SessionState`
  in `packages/protocol/src/session.ts`, read from the chat in
  `session/host/SessionHost.ts`; it travels whole as a `slice` op
- "A chat UI component that shows state the protocol carries" → read a chat's
  state with `useSessionSlice(liveChatId, key)` or
  `useLiveChatState(liveChatId)`, and host-wide state with
  `useHostSlice(key)` (`ui/hooks/useSessionSlice.ts`), from the client
  replica, never from a session, settings or a backend descriptor; a message there is a `LiveChatMessage`, whose notes are
  `NoteRef`s; tests give it `fakeSessionClient` (`ui/testing/`)
- "The open chats' tabs" → host state: the `tabs` slice, one `ChatTab` per
  chat with a tab in the host's tab order, built field by field in
  `session/host/chatTabs.ts`; the app's `LiveChatTab` adds feature fields
  through `TabExtension`, filled by a function the composition
  (`agentMode/index.ts`) hands in. Creating a chat, closing a tab and renaming
  are `HostCommand`s sent with `useHostCommand()`
- "Which chat a chat UI shows, and which project it is in" → the
  connection's own view, read with `useClientView()` and changed with the
  `showChat` and `enterScope` host commands; the manager keeps one view per
  connection (`openView`, `getView`, `closeView`), every flow that picks the
  next chat names the view it moves, and a chat counts as shown while any
  view shows it. `SessionHost.ts` sends a connection only its own view, and
  a connection's feeds and view end when its client is disposed. Desktop
  flows that start outside the chat UI (commands, the file menu, chat links,
  the Navigator, settings) name the desktop's view, `plugin.agentDesktopView`
- "A chat UI component that acts on a chat" → send a `ChatCommand`
  (`packages/protocol/src/commands.ts`) with `useChatCommand(liveChatId)`,
  never a call into a session; its effect arrives as ops, and its one
  result says whether the host ran it (and, for `takeWithdrawnPrompts`, hands
  back the withdrawn messages). The host checks and runs it in
  `session/host/chatCommands.ts` against the chat's own `AgentSession`
  methods; a note in a `send` arrives as a `NoteRef`, and the host swaps in
  the vault's file when the vault still has it. A model, effort or mode
  switch (`selectModel`, `selectMode`) and a switch to another agent
  (`switchAgent`, which replaces the chat in its tab and saves that agent as
  the default) are checked in `session/host/chatPickers.ts` against what the
  chat's pickers offer now (the picker catalog, and the chat's own model,
  modes and `canSwitchAgent`, which reach the client as slices) and run
  through the manager
- "Saving an agent's default model or effort from the settings tab" → a
  `HostCommand` (`setDefaultModel`) checked against the picker catalog in
  `session/host/chatPickers.ts`; the settings tab's `Default model` reads
  the catalog and sends it through the plugin's session client, so no setting
  crosses to a client
- "Which chat id is which" → `SessionId` is the agent's own session id
  (`backendSessionId`, on backend events and permission prompts);
  `LiveChatId` is `AgentSession.internalId`, one per chat while it is live on
  the host, and the id a `feed: "chat"` subscription names; the
  `feed: "host"` subscription names no id; a chat-history id is the chat
  note's path or `buildNativeChatId(...)` and outlives reopening
- "ACP wire types, JSON-RPC subprocess plumbing, vault-backed ACP client,
  ACP↔domain translators" → `acp/` (the **only** layer that imports
  `@agentclientprotocol/sdk`)
- "In-process driver for an SDK that produces session-domain events
  natively" → `sdk/`
- "Helper used by more than one backend" → `backends/shared/`
- "Knows about a specific binary, install path, BYOK keys, vendor models" → `backends/<id>/`
- "React component or modal" → `ui/` (generic) or `backends/<id>/`
  (backend-specific)
- "Canonical-store skill discovery, symlink lifecycle, SKILL.md
  parser/serializer, Skills settings tab (reads `backends/registry.ts`
  for the brand list)" → `skills/`
- "A tool call that gets its own card in the agent trail" → a `ToolCardKind`
  (`ui/activityGroups.ts`) in the tool's feature module, listed in
  `ui/toolCardKinds.tsx`
- "A feature's state on a chat, or a card it shows after a turn" → a
  `ChatStateKey` and `ChatExtension` (`session/chatExtension.ts`) plus a
  function that builds its `ChatCardSlot` (`ui/chatCards.tsx`) from the
  services the card uses, in the feature's module; list the extension in
  `index.ts` and the slot in the app's `chatCardSlotOrder.ts`, which sets the
  order of cards placed after the same reply. The desktop's services come from
  `desktopChatCardServices.ts`. The pane reads the list from
  `ChatCardSlotsContext`, which the chat view, the component gallery and the
  pane's tests provide. A card
  changes its state only through the named `actions` its extension declares,
  which the slot calls with `act(name, args)`; each action checks its
  arguments and returns `INVALID_CARD_ARGS` for bad ones. Never add
  feature methods to `AgentSession` or `AgentChatMessages`.
- "A feature draws a message its own way in the pane (a relayed reply, lines
  above a reply, extras for the reply's trail, who asked for a permission)" →
  a `MessageRowKind` (`ui/messageRowKinds.tsx`) in the feature's module that
  claims messages from their plain data and returns what to draw; list it in
  the app's `messageRowKindOrder.ts`, whose order decides which kind draws a
  message two kinds could claim. The pane draws every message no kind claims
  exactly as core chat does, and reads the list from `MessageRowKindsContext`,
  which the chat view, the component gallery and the pane's tests provide.
  Never add a feature branch to `AgentChatMessages`.
- "A feature draws a tab's face or changes when a tab gets a dot" → a
  `TabFace` (`ui/tabFaces.ts`) in the feature's module, handed to
  `CopilotAgentView` by the app; the strip reads it from `TabFaceContext`,
  whose default draws each agent's own icon and dots tabs by the agent's own
  rule. The strip takes whether it is hidden as a prop from `AgentHome`, and
  imports no feature.
- "The message pane opens an Obsidian view (a turn diff, a plan preview)" →
  a callback on `ChatDesktopViews` (`ui/chatDesktopViews.ts`), which
  `AgentHome` fills; the pane, the plan card and the task view hide the
  affordance when they get none. A task's output file is read through the
  reader the app hands `CopilotAgentView` (`TaskOutputReaderContext`), so
  chat code never reads files itself
- "Plugin-level wiring" → `index.ts` only

## Modals and dialogs

**Use Obsidian's native `Modal`** (from `obsidian`). It gives us correct
popout-window behavior, native header chrome, ESC handling, and visual
consistency with the rest of the plugin.

The standard pattern is in `apps/obsidian/src/components/modals/ConfirmModal.tsx` and
`apps/obsidian/src/agentMode/skills/ui/DeleteConfirmDialog.tsx`. If a surface must live
inside an existing React tree, keep its visual content as a presentational
component and host it from an Obsidian modal instead of introducing a second
modal system.

## BackendDescriptor surface

The descriptor is the contract `session/`, `sdk/`, and `ui/` rely on.

If a UI component needs something the descriptor doesn't expose, **add
it to the descriptor** — don't reach into a specific backend. The
descriptor will keep growing; that's by design.

## Debugging tips

### Inspect full Agent Mode frames

The default debug log truncates each frame's payload to 400 chars. For
diagnostic frame logs with larger payload summaries, turn on
**Settings → Advanced → Debugging & support → Agent activity log**.

When enabled, every parsed frame is appended as one NDJSON line outside the
vault, under the OS temp directory:

```text
<tmp>/obsidian-copilot/acp-frames/<vault-hash>/acp-frames.ndjson
```

Each line is a `FrameRecord` (`apps/obsidian/src/agentMode/session/debugSink.ts`):

```ts
{ ts, dir: "→" | "←", tag, kind: "request" | "notif" | "result" | "error" | "raw",
  method, id, payload }
```

`dir` is from the plugin's perspective: `→` = sent to the agent,
`←` = received from the agent. `tag` is the backend id (e.g. `claude-sdk`,
`opencode`, `codex`). The ACP runtime (`acp/debugTap`) and the Claude SDK
adapter (`sdk/sdkDebugTap`) both feed the shared sink, so JSON-RPC and
SDK turns appear in the same file.

Useful queries:

```bash
LOG="<path shown in Settings → Advanced → Agent activity log>"

# count frames by method
jq -r .method "$LOG" | sort | uniq -c | sort -rn

# inspect every session/update payload
jq -c 'select(.method=="session/update") | .payload' "$LOG"

# only frames for one backend
jq -c 'select(.tag=="claude-sdk")' "$LOG"
```

The file is append-only and bounded. Oversized individual frames are replaced
with a `__truncated` summary, and at 50 MB the file rotates to
`acp-frames.old.ndjson` (overwriting any prior `.old`) in the same temp
folder. Use the **Open** / **Clear** buttons in the same settings section, or
delete the files directly. Disable the toggle when not actively debugging.
