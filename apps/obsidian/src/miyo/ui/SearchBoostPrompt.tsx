import { Button } from "@/components/ui/button";
import { createProductUrl, PRODUCT_URLS } from "@/lib/productLinks";
import { cn } from "@/lib/utils";
import { FileText, Search, Sparkles } from "lucide-react";
import React, { useId } from "react";

const EXAMPLE_LIST = "tw-m-0 tw-list-none tw-p-0 tw-text-muted";
const EXAMPLE_ROW = "tw-flex tw-min-h-7 tw-items-center tw-gap-1.5 tw-rounded-md tw-px-2";
const EXAMPLE_ICON = "tw-hidden tw-size-3.5 tw-shrink-0 @[20rem]/example:tw-block";

function BoostExample() {
  const before = useId();
  const boosted = useId();
  const otherNotes = ["Launch ideas", "Launch video"].map((title) => (
    <li key={title} className={EXAMPLE_ROW}>
      <FileText aria-hidden="true" className={EXAMPLE_ICON} />
      {title}
    </li>
  ));
  return (
    <figure className="tw-m-0 tw-rounded-xl tw-border tw-border-solid tw-border-border tw-bg-gradient-to-tr tw-from-purple-rgb/10 tw-via-transparent tw-to-cyan-rgb/10 tw-p-3 tw-@container/example">
      <figcaption className="tw-mb-3 tw-flex tw-items-center tw-gap-2 tw-rounded-lg tw-bg-primary tw-px-3 tw-py-2 tw-text-normal tw-shadow-sm">
        <Search aria-hidden="true" className="tw-size-4 tw-shrink-0 tw-text-muted" />
        When do we launch?
        <span className="tw-ml-auto tw-text-ui-smaller tw-text-muted">Example</span>
      </figcaption>
      <div className="tw-grid tw-grid-cols-[1fr_14%_1fr] tw-items-center tw-gap-y-1 tw-text-ui-smaller @[20rem]/example:tw-text-ui-small">
        <div id={before} className="tw-px-2 tw-font-medium tw-text-muted">
          Before
        </div>
        <div
          id={boosted}
          className="tw-col-start-3 tw-flex tw-items-center tw-gap-1.5 tw-px-2 tw-font-semibold tw-text-accent"
        >
          <Sparkles aria-hidden="true" className="tw-size-3.5 tw-fill-current" />
          AI boost
        </div>
        <ol aria-labelledby={before} className={EXAMPLE_LIST}>
          {otherNotes}
          <li className={cn(EXAMPLE_ROW, "tw-bg-modifier-hover tw-text-normal")}>
            <FileText aria-hidden="true" className={EXAMPLE_ICON} />
            Release dates
          </li>
        </ol>
        <svg
          aria-hidden="true"
          viewBox="0 0 56 84"
          preserveAspectRatio="none"
          className="tw-h-0 tw-min-h-full tw-w-full tw-text-accent"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M5 70 C36 70 17 14 50 14 M44 8 L50 14 L44 20" />
        </svg>
        <ol aria-labelledby={boosted} className={EXAMPLE_LIST}>
          <li
            className={cn(
              EXAMPLE_ROW,
              "tw-bg-gradient-to-r tw-from-purple-rgb/20 tw-via-pink-rgb/10 tw-to-cyan-rgb/20 tw-font-semibold tw-text-normal"
            )}
          >
            <FileText aria-hidden="true" className={cn(EXAMPLE_ICON, "tw-text-accent")} />
            Release dates
          </li>
          {otherNotes}
        </ol>
      </div>
    </figure>
  );
}

interface SearchBoostPromptProps {
  plus: boolean;
  onEnable: () => void;
  onClose: () => void;
}

export function SearchBoostPrompt({ plus, onEnable, onClose }: SearchBoostPromptProps) {
  return (
    <div className="tw-flex tw-flex-col tw-gap-4 tw-text-ui-small">
      <BoostExample />
      <div>AI boost uses note excerpts to bring the best matches to the top.</div>
      <div>
        Your search text, file details, and note excerpts are sent to Brevilabs for scoring.{" "}
        <a
          className="tw-inline-block"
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
