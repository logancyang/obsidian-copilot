import { Button } from "@/components/ui/button";
import { createProductUrl, PRODUCT_URLS } from "@/lib/productLinks";
import { Sparkles } from "lucide-react";
import React from "react";

interface SearchBoostPromptProps {
  plus: boolean;
  onEnable: () => void;
  onClose: () => void;
}

export function SearchBoostPrompt({ plus, onEnable, onClose }: SearchBoostPromptProps) {
  return (
    <div className="tw-flex tw-flex-col tw-gap-4 tw-text-ui-small">
      <div className="tw-flex tw-items-center tw-gap-2 tw-text-ui-medium tw-font-semibold">
        <Sparkles aria-hidden="true" className="tw-size-5 tw-text-accent" />
        AI boost for Copilot Plus
      </div>
      <div>
        AI boost checks which notes best answer your search and moves the most relevant matches to
        the top.
      </div>
      <div className="tw-flex tw-flex-col tw-gap-2 tw-rounded-lg tw-bg-secondary tw-p-3">
        <strong>What leaves your device</strong>
        <div>
          When you search notes, including in All, Copilot sends your search text, file details and
          excerpts from up to 25 files to Brevilabs and its AI provider, TypeSafe AI. This also
          applies when Miyo runs locally.
        </div>
        <a
          href="https://docs.obsidiancopilot.com/copilot-search/#what-gets-shared"
          target="_blank"
          rel="noreferrer"
        >
          Learn what gets shared
        </a>
      </div>
      <div>You can turn off AI boost in search at any time. Miyo will keep working.</div>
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
