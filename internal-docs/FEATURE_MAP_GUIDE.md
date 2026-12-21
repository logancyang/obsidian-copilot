# Feature map guide

How to test a change against [`feature-map/`](feature-map/README.md) and keep the map true. The map describes what users can do and see, so it changes when the product does, not when the code does.

## Testing a change against the map

An edit to the map can hide a lost behavior: the text matches the new build, and nobody notices what users can no longer do. For every user-facing change:

1. **Before coding,** read the entries for the features the change touches. They are what users have today.
2. **In the live check,** walk those entries as the base branch has them, for example `git show origin/master:internal-docs/feature-map/projects.md`, not as the change rewrites them. For a UI change, someone other than the builder, a person or a separate agent, does the walk.
3. **In the PR,** list each promise the change removes or weakens under `What`, as "Users lose: …". Say why it is intended, or what users do instead in every layout and license the promise covered. If there is no answer, the change is not finished.

A step that fails is a finding about the build or about the map. Check the code before deciding which.

## When to update

After every user-facing change, check the feature files the change touches. Update the map only when one of these changed:

- A part of the screen, a control, or an entry point was added, removed, or renamed.
- A rule the user can observe changed, such as what keeps a chat's agent running.
- Verifying the change hit a trap the next run would hit too.

Refactors, moved files, internal renames, and bug fixes that restore the documented behavior need no update.

## What is a feature

A part of the screen a user can point at, named by its UI noun. Give a part its own file when it has its own actions. Goals ("go back to a past chat") and internal concepts (sessions, managers) are not features.

A new feature goes in the README under its area, with a file that fills every section of the entry contract in the same change. Link another feature to its file wherever a section first mentions it; never name a feature in code formatting.

The map does not claim full coverage. A sub-feature list holds what someone has mapped, not every capability. When you find one it misses, add it.

## Writing an entry

Follow the README's entry contract: an H1, one line on what the user sees, then the four H2s.

- **Sub-features:** `kebab-id: one line` per capability the user can see. Each should be small enough to verify on its own and could grow into its own file. Keep IDs stable; rename one only when the capability changes.
- **How to get to it:** every entry point, by its visible name: commands, buttons, menus.
- **Driving it:** one bullet per sub-feature at least, as `Label: user action. Observable result.` Describe only what the user does and sees in the app; how to drive it belongs to whoever runs the map. Shared setup lives in the README's Baseline; name extra state only when the feature needs it, such as a license. Edge cases belong in unit tests, not here.
- **Gotchas:** product behavior that surprises: a rule that reaches past this feature, or one that changes tend to break. How to find a control or set up a run belongs in `TESTING_GUIDE.md`.

## Multi-surface journeys

Most behavior belongs to one feature: the one where the user acts. When its result shows somewhere else, say where to look ("its row no longer offers `Shut down`"), but keep it in the acting feature's file.

Add a journey to `multi-surface-journeys.md` only when testing the features one at a time missed a real problem that crosses them. A journey is one thing a user sets out to do: an H2 named by the user's goal, one line on that goal, a step for each feature it crosses, and a `Touches:` line linking every feature involved. Name controls as the feature files do, and do not restate their rules.

## Keep out

- File paths, function and class names, CSS selectors and classes, data attributes, and internal state names. Visible names and tooltips are fine: they change only when the UI copy changes, and then the entry must change anyway.
- Edit history and rationale for past versions. Those go in the PR.

Before committing, check the diff has no `src/`, `.ts`, or `()` and run `npm run format`.
