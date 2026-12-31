import { SupporterPreviewUpsell } from "@/components/modals/SupporterPreviewUpsell";
import { SlopExample } from "@/slopCheck/ui/SlopExample";
import React from "react";

const UPSELL_POINTS: readonly string[] = Object.freeze([
  "See every sentence that sounds like AI slop, marked where it stands",
  "Learn which AI pattern each one follows and how to fix it",
  "Watch the slop score change as you edit, in English and Chinese",
]);

export function SlopCheckOffer() {
  return (
    <div className="tw-flex tw-size-full tw-flex-col tw-gap-4 tw-overflow-y-auto tw-p-4">
      <h2 className="tw-m-0 tw-text-xl tw-font-bold">Does your note sound like AI slop?</h2>
      <SupporterPreviewUpsell
        description="The AI slop check is a preview for Supporters. AI slop is text that sounds like nobody meant it. Copilot shows you where a note has it, and you decide what to change."
        points={UPSELL_POINTS}
        media={<SlopExample />}
        medium="slop_check"
      />
    </div>
  );
}
