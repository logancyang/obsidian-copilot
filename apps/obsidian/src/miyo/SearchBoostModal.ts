import { ReactModal } from "@/components/modals/ReactModal";
import { SearchBoostPrompt } from "@/miyo/ui/SearchBoostPrompt";
import type { App } from "obsidian";
import { createElement } from "react";
export class SearchBoostModal extends ReactModal {
  constructor(app: App) {
    super(app, "AI boost for Copilot Plus");
  }
  protected renderContent(close: () => void) {
    return createElement(SearchBoostPrompt, { onClose: close });
  }
}
