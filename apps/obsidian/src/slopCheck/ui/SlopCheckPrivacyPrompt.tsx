import { Button } from "@/components/ui/button";
import { Info } from "lucide-react";
import React from "react";

const SLOP_CHECK_DOCS_URL = "https://docs.obsidiancopilot.com/ai-slop-check/";

interface SlopCheckPrivacyPromptProps {
  onAccept: () => void;
  onClose: () => void;
}

export function SlopCheckPrivacyPrompt({ onAccept, onClose }: SlopCheckPrivacyPromptProps) {
  return (
    <div className="tw-flex tw-flex-col tw-gap-4 tw-text-ui-small">
      <p className="tw-m-0">
        Copilot underlines the sentences that sound like AI slop, tells you why, and gives the note
        a slop score from 0 to 100. Your text stays as you wrote it.
      </p>
      <div
        role="note"
        className="tw-flex tw-items-start tw-gap-2 tw-rounded-lg tw-bg-secondary tw-p-3 tw-text-muted"
      >
        <Info aria-hidden="true" className="tw-mt-0.5 tw-size-4 tw-shrink-0" />
        <div>
          To find them, Copilot sends this note’s sentences to Brevilabs, which passes them on to
          TypeSafe AI, the company that runs the model. While the check is open, sentences you
          change are sent too. Brevilabs doesn’t keep them, and notes you don’t check are never
          sent.{" "}
          <a
            className="tw-inline-block"
            href={`${SLOP_CHECK_DOCS_URL}#what-gets-shared`}
            target="_blank"
            rel="noreferrer"
          >
            Learn what gets shared
          </a>
        </div>
      </div>
      <div className="tw-flex tw-flex-wrap tw-justify-end tw-gap-2">
        <Button variant="secondary" onClick={onClose}>
          Not now
        </Button>
        <Button
          onClick={() => {
            onClose();
            onAccept();
          }}
        >
          Check this note
        </Button>
      </div>
    </div>
  );
}
