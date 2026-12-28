import { RelevantNotes } from "@/components/chat-components/RelevantNotes";
import { RELEVANT_NOTES_ICON_ID, RELEVANT_NOTES_VIEWTYPE } from "@/constants";
import { EventTargetContext } from "@/context";
import { createPluginRoot } from "@/utils/react/createPluginRoot";
import { registerActiveLeafChangeBridge } from "@/utils/registerActiveLeafChangeBridge";
import { ItemView, type TFile, WorkspaceLeaf } from "obsidian";
import * as React from "react";
import { Root } from "react-dom/client";

export default class RelevantNotesView extends ItemView {
  private root: Root | null = null;
  eventTarget: EventTarget;

  constructor(
    leaf: WorkspaceLeaf,
    private readonly onAddToChat: (note: TFile) => void
  ) {
    super(leaf);
    this.eventTarget = new EventTarget();
  }

  getViewType(): string {
    return RELEVANT_NOTES_VIEWTYPE;
  }

  getIcon(): string {
    return RELEVANT_NOTES_ICON_ID;
  }

  getTitle(): string {
    return "Copilot Relevant Notes";
  }

  getDisplayText(): string {
    return "Copilot Relevant Notes";
  }

  async onOpen(): Promise<void> {
    this.content().tabIndex = -1;
    this.root = createPluginRoot(this.content(), this.app);
    this.renderView();

    registerActiveLeafChangeBridge(this, this.eventTarget);
  }

  // Obsidian activates the pane with focus, yet with no note open the pane has no control to take it, so the keyboard
  // stayed on the page: https://github.com/Brevilabs/obsidian-copilot-private/issues/1139
  setEphemeralState(state: unknown): void {
    super.setEphemeralState(state);
    if ((state as { focus?: unknown } | null)?.focus === true) {
      this.content().focus({ preventScroll: true });
    }
  }

  private content(): HTMLElement {
    return this.containerEl.children[1] as HTMLElement;
  }

  private renderView(): void {
    if (!this.root) return;

    this.root.render(
      <EventTargetContext.Provider value={this.eventTarget}>
        <div className="tw-flex tw-size-full tw-flex-col tw-overflow-hidden">
          <RelevantNotes onAddToChat={this.onAddToChat} />
        </div>
      </EventTargetContext.Provider>
    );
  }

  async onClose(): Promise<void> {
    if (this.root) {
      this.root.unmount();
      this.root = null;
    }
  }
}
