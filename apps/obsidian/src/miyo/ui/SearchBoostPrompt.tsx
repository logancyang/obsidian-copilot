import { Button } from "@/components/ui/button";
import { createProductUrl, PRODUCT_URLS } from "@/lib/productLinks";
import React from "react";

interface SearchBoostPromptProps {
  plus: boolean;
  onEnable: () => void;
  onClose: () => void;
}

export function SearchBoostPrompt({ plus, onEnable, onClose }: SearchBoostPromptProps) {
  return (
    <div className="tw-flex tw-flex-col tw-gap-4 tw-text-ui-small">
      <div>AI boost moves the most relevant notes to the top of your results.</div>
      <div>
        Your search text, file details, and note excerpts are sent to Brevilabs for scoring.{" "}
        <a
          href="https://docs.obsidiancopilot.com/copilot-search/#what-gets-shared"
          target="_blank"
          rel="noreferrer"
        >
          Learn what gets shared
        </a>
      </div>
      <div>You can turn off AI boost in search at any time.</div>
      <div className="tw-flex tw-flex-wrap tw-justify-end tw-gap-2">
        <Button variant="secondary" onClick={onClose}>
          Keep off
        </Button>
        {plus ? (
          <Button
            onClick={() => {
              onClose();
              onEnable();
            }}
          >
            Turn on AI boost
          </Button>
        ) : (
          <Button asChild>
            <a
              href={createProductUrl(PRODUCT_URLS.COPILOT_PRICING, "miyo_note_search_dialog")}
              target="_blank"
              rel="noreferrer"
            >
              Upgrade to Plus
            </a>
          </Button>
        )}
      </div>
    </div>
  );
}
