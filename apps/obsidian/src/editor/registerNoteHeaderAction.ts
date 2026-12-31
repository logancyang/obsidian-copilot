import { MarkdownView, type App, type Component, type TFile } from "obsidian";

export interface NoteHeaderAction {
  icon: string;
  title: string;
  className?: string;
  isOffered?: () => boolean;
  onClick: (file: TFile, view: MarkdownView) => void;
}

export function registerNoteHeaderAction(
  app: App,
  component: Component,
  { icon, title, className, isOffered = () => true, onClick }: NoteHeaderAction
): () => void {
  const { workspace } = app;
  const actions = new Map<MarkdownView, HTMLElement>();

  const remove = (view: MarkdownView): void => {
    actions.get(view)?.remove();
    actions.delete(view);
  };
  const sync = (): void => {
    const offered = isOffered();
    const views = workspace
      .getLeavesOfType("markdown")
      .flatMap(({ view }) => (view instanceof MarkdownView ? [view] : []));
    for (const view of [...actions.keys()]) if (!offered || !views.includes(view)) remove(view);
    if (!offered) return;
    for (const view of views) {
      if (actions.has(view)) continue;
      const action = view.addAction(icon, title, () => {
        // The clicked view's own note, because opening a panel can move focus.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/579
        if (view.file) onClick(view.file, view);
      });
      if (className) action.addClass(className);
      actions.set(view, action);
    }
  };

  workspace.onLayoutReady(sync);
  component.registerEvent(workspace.on("layout-change", sync));
  component.register(() => [...actions.keys()].forEach(remove));
  return sync;
}
