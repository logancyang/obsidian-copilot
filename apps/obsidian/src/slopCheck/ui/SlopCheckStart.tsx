import { Button } from "@/components/ui/button";
import { SlopExample } from "@/slopCheck/ui/SlopExample";
import React from "react";

const SLOP_CHECK_DOCS_URL = "https://docs.obsidiancopilot.com/ai-slop-check/";

interface SlopCheckStartProps {
  longNote?: number;
  onCheck: () => void;
}

export function SlopCheckStart({ longNote, onCheck }: SlopCheckStartProps) {
  return (
    <>
      <h2 className="tw-m-0 tw-text-xl tw-font-bold">Does this note sound like AI slop?</h2>
      <p className="tw-m-0">
        Copilot underlines the sentences that do, tells you why, and gives the note a slop score
        from 0 to 100. Your text stays as you wrote it.
      </p>
      <SlopExample />
      {longNote !== undefined && (
        <p role="status" className="tw-m-0 tw-font-medium">
          This is a long note with {longNote.toLocaleString("en")} sentences, so checking it takes a
          while.
        </p>
      )}
      <Button className="tw-w-full" onClick={onCheck}>
        {longNote === undefined ? "Check this note" : "Check the whole note"}
      </Button>
      <p className="tw-m-0 tw-text-ui-smaller tw-text-muted">
        To find them, Copilot sends this note’s sentences to Brevilabs, which passes them on to
        TypeSafe AI, the company that runs the model. Until you stop the check, sentences you change
        are sent too. Brevilabs doesn’t keep them, and notes you don’t check are never sent.{" "}
        <a
          className="tw-inline-block"
          href={`${SLOP_CHECK_DOCS_URL}#what-gets-shared`}
          target="_blank"
          rel="noreferrer"
        >
          Learn what gets shared
        </a>
      </p>
    </>
  );
}
