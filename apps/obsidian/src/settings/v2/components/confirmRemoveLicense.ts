import { ConfirmModal } from "@/components/modals/ConfirmModal";
import { removeLicense } from "@/plusUtils";
import type { App } from "obsidian";

export function confirmRemoveLicense(app: App): void {
  new ConfirmModal(
    app,
    removeLicense,
    "Plus features turn off until you apply a license key again. Your plan itself is not affected.",
    "Remove license?",
    "Confirm",
    "Cancel",
    undefined,
    "destructive"
  ).open();
}
