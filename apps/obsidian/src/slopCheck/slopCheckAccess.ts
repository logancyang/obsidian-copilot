import { ReactModal } from "@/components/modals/ReactModal";
import { SupporterPreviewUpsell } from "@/components/modals/SupporterPreviewUpsell";
import { ensureLicenseEntitlement } from "@/entitlement/paidActions";
import { hasVerifiedFeature, isEntitlementVerificationPending } from "@/plusUtils";
import { SlopCheckPrivacyPrompt } from "@/slopCheck/ui/SlopCheckPrivacyPrompt";
import { SlopExample } from "@/slopCheck/ui/SlopExample";
import type { App } from "obsidian";
import { createElement, type ReactElement } from "react";

export const SLOP_CHECK_ACCEPTED_KEY = "copilot-slop-check-accepted";

const UPSELL_POINTS: readonly string[] = Object.freeze([
  "See every sentence that sounds like AI slop, marked where it stands",
  "Click a mark to learn which AI pattern it is and how to fix it",
  "Watch the slop score change as you edit, in English and Chinese",
]);

export class SlopCheckUpsellModal extends ReactModal {
  constructor(app: App) {
    super(app, "AI slop check is a preview for Supporters");
  }

  protected renderContent(close: () => void): ReactElement {
    return createElement(SupporterPreviewUpsell, {
      description:
        "AI slop is text that sounds like nobody meant it. Copilot shows you where a note has it, and you decide what to change.",
      points: UPSELL_POINTS,
      media: createElement(SlopExample),
      medium: "slop_check",
      onClose: close,
    });
  }
}

export class SlopCheckPrivacyModal extends ReactModal {
  constructor(
    app: App,
    private readonly onAccept: () => void
  ) {
    super(app, "Check this note for AI slop?");
  }

  protected renderContent(close: () => void): ReactElement {
    return createElement(SlopCheckPrivacyPrompt, { onAccept: this.onAccept, onClose: close });
  }
}

// A stored license still being verified counts as access, so a Supporter who checks a note right after startup never sees the upsell.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1185
const hasPreview = () => isEntitlementVerificationPending() || hasVerifiedFeature("preview");

export async function withSlopCheckAccess(
  app: App,
  start: (isFirstCheck: boolean) => void
): Promise<void> {
  if (!(await ensureLicenseEntitlement(app, "preview", hasPreview))) {
    new SlopCheckUpsellModal(app).open();
    return;
  }
  if (app.loadLocalStorage(SLOP_CHECK_ACCEPTED_KEY) === true) {
    start(false);
    return;
  }
  new SlopCheckPrivacyModal(app, () => {
    app.saveLocalStorage(SLOP_CHECK_ACCEPTED_KEY, true);
    start(true);
  }).open();
}
