# Style & Code Guide

Detailed coding conventions for this repo. The cross-cutting principles in
`AGENTS.md` (generalizable solutions, referential stability, issue-linked comments,
no direct `console` calls) always apply; this guide carries the full detail behind the
language, comment, styling, and code-structure rules.

## TypeScript

- Use absolute imports with `@/` prefix: `import { ChainType } from "@/chainFactory"`. Import a workspace package by its name: `@copilot/core/...`
- Prefer const assertions and type inference where appropriate
- Use interface for object shapes, type for unions/aliases

## Import boundaries

ESLint enforces module boundaries in two forms: layer rules
(`eslint-plugin-boundaries`, built from the boxes and edges in the root
`architecture.json`) and path fences (`no-restricted-imports`
allowlists, e.g. the gallery/story fence and the `apps/obsidian/src/components/ui`
purity fence).

`architecture.json` splits `apps/obsidian/src/` and `packages/` by where code runs, and each box is named
after the monorepo module its code belongs in. Three boxes, listed under
`runsAnywhere`, must run in any shell, the phone app included: `core` (the
basics everything shares, package `packages/core`), `protocol` (the session
protocol, `packages/protocol`) and the **client** boxes, `client/chat` and
`client/features/<name>` (`packages/client`). They import no `obsidian`, no
Electron, no Node, and no host box, and client code reaches the host only
through the session protocol or the shell interface. **Host** boxes
(`host/chat` for the chat engine, `host/backends`, `host/platform` for
settings and services, and `host/features/<name>`) belong to the Obsidian
plugin, `apps/obsidian`, and may use all of those. **Quick Chat** is a legacy
box of its own in the plugin: it runs in Obsidian on desktop and phones,
stays outside the session protocol, and only the app imports it, so it can be
deleted as one box.

The **shell interface** is `UiShell` (`packages/core/src/uiShell.ts`), read
with `useUiShell()` from `@copilot/core/uiShellContext`. Through it, UI code
in any box asks the app it runs in for what that app or device owns: the
platform facts (`platform.isMobile`, `platform.isMacOS`), `notify()` for a
notice, `openNote()` and `openPath()` to open a vault note or a path,
`insertAtCursor()` to put text in the open note, and `paneForClick()` to say
which pane a link click opens in. `useOpenLinkClickProps()` from
`@copilot/core/openLinkClickProps` hands `paneForClick()` the click's button
and modifier keys as plain data and passes its answer to the open call, so no
DOM event crosses the shell. The plugin's `onload()` (and the component
gallery's) installs the Obsidian shell
(`apps/obsidian/src/services/obsidianUiShell.ts`) with `setPluginRootShell()`,
and every root made by `createPluginRoot` provides it.
A member belongs on the shell only when a client caller needs it now and it
is plain data or a call with plain arguments; add it in the change that
converts its first caller. The shell never exposes the plugin, the `App`,
the settings object, a vault or a service. Host-owned settings (models,
agents, API keys) and chat state reach the client through the session
protocol; a device preference such as the license arrives on the shell as a
plain value. Host code never takes the shell: it takes what it reads as
explicit parameters. A plain function that needs the shell takes it as a
parameter from its React caller. Tests provide `createFakeUiShell()` from
`@copilot/core/testing/fakeUiShell`; with no provider, UI reads desktop facts
and `notify()` throws.

A feature is two modules with the same name: its client half (screens,
hooks, and the types and protocol messages both halves share) and its host
half (stores, tools, prompt sections), which may import its own client half
and nothing of another feature. Inside the client, the chat UI never imports
a feature and features never import each other: a feature plugs into slots
the chat UI defines, so it can be removed by deleting its two folders and its
registration.

**When a fence rejects an import, fix the structure — never the fence.**
A rejected import means the file is in the wrong place or the dependency
points the wrong way. In order of preference:

1. **Move the file** so it fits an existing boundary. Example: the
   gallery fence admits any `ui/` folder, so a presentational component
   that needs a story belongs under one — `apps/obsidian/src/agentMode/skills/ui/` and
   `apps/obsidian/src/agentMode/backends/shared/ui/` follow this convention inside
   layers whose other modules are plugin-coupled.
2. **Re-route the dependency** — pass plugin state in as props, or
   extend the contract surface the boundary already exposes (e.g.
   `BackendDescriptor`) instead of reaching across layers.
3. **Create a new boundary** when a genuinely new kind of module has
   appeared: a named folder plus its own lint rule and a documented
   contract (see "Adding a new layer" in `apps/obsidian/src/agentMode/AGENTS.md`).

Never widen a fence with a per-file exemption (a `SomeComponent$` regex
carve-out, an extra `!@/...` negation for one module). Each carve-out
silently redefines what the boundary means, invites the next one, and
leaves the file somewhere its folder no longer describes. The same holds
for `architecture.debt.json`: it lists the violations that existed when the
rules landed and only shrinks; never add an entry to make a new import pass.
CI fails a pull request whose totals in that file grow against its base branch;
`npm run lint:debt` runs the same check against `origin/master`.
A comment cannot silence `boundaries/*` or `copilot/no-host-access-in-client` either: lint rejects an `eslint-disable` comment that names them or names no rule, and rejects `/* eslint ... */` config comments in `apps/obsidian/src/` and `packages/*/src/`.
If none of the
three options above works, the boundary itself is wrong — change the
boundary deliberately, in its own reviewed change, with the layer rules
in `apps/obsidian/src/agentMode/AGENTS.md` updated to match.

## React

- Custom hooks for reusable logic
- Props interfaces defined above components
- Design every component as a reusable, isolated module that makes no
  assumption about where it is rendered. Name its props, branches, and tests
  after what the component does, not after the caller's state: an
  `AgentProjectHeader` takes `canLeaveProject`, not `sidebarOpen`. The caller
  maps its own state onto those props (`canLeaveProject={!sidebarOpen}`), and
  any comment explaining why lives at that mapping. Caller-specific selection
  logic, such as which sections a particular screen shows, belongs in the
  caller, not in the component's module.
- Prefer `useSyncExternalStore` for mutable external sources that expose a
  snapshot and subscription. Do not subscribe and increment dummy state solely
  to force a render. Snapshots must remain referentially stable while their
  semantic value is unchanged; continue to use `useState` for component-owned
  UI state.

## Comments

Comments are never compiled or tested, so they drift from the code and mislead the next reader,
human or agent. Names, types, and tests carry **what** the code does; a GitHub issue carries the
**why**.

- **Every JavaScript/TypeScript comment links a GitHub issue.** A comment exists only to record a
  tricky decision tied to a specific issue: one line of why plus the issue's full URL
  (`https://github.com/OWNER/REPO/issues/N`). Short refs (`#123`, `owner/repo#123`) and PR links do
  not count. A block of consecutive standalone `//` lines counts as one comment, so the URL may sit
  on any of its lines. `copilot/issue-linked-comments` fails `npm run lint` on anything else.
- **No JSDoc, banners, restated logic, or issue-less TODOs.** Express a callable's contract through
  its name, parameter names, and types, and its behavior through tests. File an issue instead of
  leaving a TODO.
- **Write the line for a first-time reader of the current code.** State the constraint the code
  still has, not what a change added or removed, and never milestone or plan-step references.
- **Keep issue-linked comments true.** When you change code under one, re-read its issue and update
  or delete the comment in the same change. Delete it once the constraint no longer applies.
- **Tool directives are exempt.** `eslint-disable*` (with a `--` description), `@ts-expect-error`,
  `prettier-ignore`, `@jest-environment`, `/// <reference>`, and bundler annotations such as
  `@__PURE__` are instructions to tools, not prose.
- **An empty `catch {}` needs no comment.** Ignoring the error is already explicit in the code.

## CSS & Styling

- **NEVER edit `styles.css` directly** - This is a generated file
- **Source file**: `apps/obsidian/src/styles/tailwind.css` - Edit this file for custom CSS
- **Build process**: `npm run build:tailwind` compiles `apps/obsidian/src/styles/tailwind.css` → `styles.css`
- **Tailwind-first React styling**: Keep static styles on the React elements that own them. Do not create a component-specific selector family such as `.feature`, `.feature-copy`, and `.feature-actions` merely to replace Tailwind utilities in `className`. This hides the component's styling in a second file and leaves stale selectors, tests, and stories when the component changes.
- **Choose styling in this order**:
  1. Reuse or extend an existing shared component when the visual pattern already exists.
  2. Use configured Tailwind utilities directly on React-owned JSX. See `tailwind.config.js` for available classes.
  3. Extend `tailwind.config.js` when a missing token or utility will be reused.
  4. Add a rule to `apps/obsidian/src/styles/tailwind.css` only when React does not own the target markup, an external integration requires a stable selector, or Tailwind cannot express the required selector or property. Put a short comment beside the rule naming that constraint. A long utility list is not a reason to add custom CSS.
- **Test behavior, not styling hooks**: Do not keep one-off CSS classes so tests can find elements. Query by role, label, visible copy, or another user-facing contract. Use a `data-*` attribute only when no semantic query fits.
- **No arbitrary font-size values**: Never use Tailwind's arbitrary-value syntax for typography (e.g. `tw-text-[10.5px]`, `tw-text-[13px]`). Stick to the configured `fontSize` tokens (`tw-text-ui-smaller`, `tw-text-ui-small`, `tw-text-xs`, `tw-text-smallest`, etc.) so type stays consistent with Obsidian's CSS variables. If none of the existing tokens fit, extend the `fontSize` scale in `tailwind.config.js` rather than hard-coding a pixel value at the call site.
- **No inline `style={{ ... }}`**: Reserve the `style` prop for values that must change dynamically at runtime (computed positions, animated transforms). Static visual changes belong in Tailwind classes or the shared component (e.g. `Button` variants/sizes).
- **Always wrap Tailwind class strings with `cn()`** (from `@/lib/utils`) whenever the classes live anywhere other than a literal `className=` attribute on a JSX element — variable assignments, ternaries, function returns, props passed to other components, etc. `eslint-plugin-tailwindcss` only lints classes it can statically see inside JSX `className` literals or inside calls to its registered callees (`cn`, `clsx`, `classnames`, `ctl`, `cva`). Use `cn()` for composition too — instead of a ternary between two whole class strings, merge a shared base with conditional fragments: `cn("tw-flex tw-text-sm", expandable && "tw-cursor-pointer")`.
- **Raw `<button>` elements must be explicitly reset/styled**: Prefer the
  design-system `Button` component (`@/components/ui/button`) for ordinary
  command buttons. When the native element is a better semantic fit (for
  example tabs, segmented controls, icon-only controls, or compact custom
  widgets), a raw `<button>` is fine, but account for Preflight being off:
  explicitly set the visual reset/interaction styles you rely on (background,
  border, radius, padding, text color, hover/focus/disabled states, etc.) so
  Obsidian/browser defaults do not leak into the UI.

## Async ordering

Never make one async operation wait for another by counting ticks or sleeping. A
`setTimeout(fn, 0)`, `setTimeout(fn, n)`, `queueMicrotask`, `await Promise.resolve()`, or
chain of `.then()` hops used to "let pending work land" depends on how many hops that
work takes today. A dependency upgrade, a different runtime, or a slower machine changes
the hop count, and the wait silently stops covering the work.

Wait on an event that is ordered with the work by construction:

- **Await the work itself.** Keep and return the promise the work produces, or resolve a
  deferred at the exact point the work completes.
- **Move the work to where the order is defined.** When a library reorders events you
  need in sequence (for example, it settles a response before dispatching notifications
  read earlier), handle those events at the layer that still sees the original order.
  For example, routing ACP `session/update` notifications off the inbound message stream
  delivers every update that precedes a response on the wire before the SDK can read that
  response.
- **Signal completion explicitly.** Emit an event, bump a sequence number, or resolve a
  promise when the state you depend on is ready, and wait on that.

Yielding to keep the UI responsive during a long loop (`await` a timer between batches)
is fine, because nothing depends on what else runs during the yield. Tests follow the
same rule: await the promise under test or use Jest fake timers, never a "flush" helper
sized to the current hop count.

## Writing testable code (dependency injection)

Structure new code so it can be tested by calling it directly with plain
arguments — no singleton or import has to be live for the test to run.

1. **Pass data, not services** — If a function only needs a string (like `outputFolder`), accept it as a parameter. Don't give it access to the entire settings singleton.
2. **Singletons at the edges only** — `getSettings()`, `BrevilabsClient.getInstance()` should only be called in top-level orchestration (constructors, main entry points). Inner functions receive what they need as parameters.
3. **Pure logic in leaf modules** — Extract testable logic into small files with minimal imports. The orchestration file (which has heavy imports) calls the leaf function and passes in the dependencies.
4. **Litmus test before writing a function** — "Can I test this by calling it directly with plain arguments?" If the answer is no because of an import, that dependency should be a parameter instead.
