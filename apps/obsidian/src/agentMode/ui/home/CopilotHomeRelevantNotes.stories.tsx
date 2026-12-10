import { CopilotHomeFrame, CopilotHomeGreeting } from "@/agentMode/ui/home/CopilotHomeFrame";
import { RelevantNotesListButton } from "@/agentMode/ui/home/CopilotHomeRelevantNotes";
import {
  RelevantNoteRow,
  type RelevantNoteRowProps,
} from "@/components/chat-components/ui/RelevantNoteRow";
import {
  RelevantNotesPane,
  type RelevantNotesPaneProps,
} from "@/components/chat-components/ui/RelevantNotesPane";
import { RelevantNotesToolbar } from "@/components/chat-components/ui/RelevantNotesToolbar";
import { createProductUrl, PRODUCT_URLS } from "@/lib/productLinks";
import type { Meta, StoryObj } from "@/lib/story";
import React, { useEffect, useRef } from "react";
import { HOME_TOP_ROW } from "@/agentMode/ui/testing/homeTopRow";

type RelevantNoteEntry = RelevantNoteRowProps["note"];

interface RelevantNotesStoryProps {
  status: RelevantNotesPaneProps["status"];
  notes: readonly RelevantNoteEntry[];
  open: boolean;
}

function entry(
  path: string,
  score: number,
  links: Partial<RelevantNoteEntry["metadata"]> = {}
): RelevantNoteEntry {
  return {
    note: { path, title: path.slice(path.lastIndexOf("/") + 1, -3) },
    metadata: { score, hasOutgoingLinks: false, hasBacklinks: false, ...links },
  };
}

const LAUNCH_NOTES: readonly RelevantNoteEntry[] = [
  entry("Launch/Pricing page.md", 0.82, { hasOutgoingLinks: true }),
  entry("Launch/Announcement.md", 0.77, { hasBacklinks: true }),
  entry("Interviews/Interview notes: churned users.md", 0.64),
  entry("Daily/2026-12-07.md", 0.58),
];

function RelevantNotesList({ status, notes }: Omit<RelevantNotesStoryProps, "open">) {
  return (
    <div className="tw-flex tw-min-h-full tw-w-full tw-flex-1 tw-flex-col">
      <RelevantNotesToolbar
        activeFileName="Launch plan"
        liveUpdate={{ enabled: true, onChange: () => undefined }}
      />
      <div className="tw-relative tw-min-h-0 tw-flex-1">
        <div className="tw-absolute tw-inset-0 tw-overflow-y-auto tw-p-2">
          <RelevantNotesPane
            status={status}
            noteRows={notes.map((note) => (
              <RelevantNoteRow
                key={note.note.path}
                note={note}
                exiting={false}
                entering={false}
                animated={false}
                rowRef={() => undefined}
                onAddToChat={() => undefined}
                onNavigateToNote={() => undefined}
              />
            ))}
            actions={{
              miyoDownloadUrl: createProductUrl(PRODUCT_URLS.MIYO, "relevant_notes"),
              onOpenMiyoSettings: () => undefined,
              onRefresh: () => undefined,
              reviewIndexing: { destination: "miyo", onSelect: () => undefined },
            }}
          />
        </div>
      </div>
    </div>
  );
}

function ComposerFixture() {
  return (
    <div className="tw-mx-2 tw-mb-2 tw-flex tw-min-h-28 tw-flex-col tw-justify-between tw-rounded-md tw-border tw-border-solid tw-border-border tw-bg-primary tw-p-3 tw-text-ui-small">
      <div className="tw-truncate tw-text-muted">Ask Maya anything • @ to add context</div>
      <div className="tw-truncate tw-text-muted">Default (recommended) · high</div>
    </div>
  );
}

function RelevantNotesStory({ status, notes, open }: RelevantNotesStoryProps) {
  const ref = useRef<HTMLDivElement>(null);
  const opened = useRef(false);
  useEffect(() => {
    if (!open || opened.current) return;
    opened.current = true;
    ref.current?.querySelector<HTMLButtonElement>("[aria-label='Relevant notes']")?.click();
  }, [open]);
  return (
    <div ref={ref} className="tw-size-full">
      <CopilotHomeFrame
        showTopLine
        onOpenSettings={() => {}}
        {...HOME_TOP_ROW}
        relevantNotes={
          <RelevantNotesListButton onOpenPane={() => {}}>
            <RelevantNotesList status={status} notes={notes} />
          </RelevantNotesListButton>
        }
      >
        <CopilotHomeGreeting />
        <ComposerFixture />
      </CopilotHomeFrame>
    </div>
  );
}

const meta = {
  title: "Agent Mode/Copilot Home/Relevant Notes",
  component: RelevantNotesStory,
  args: { status: "matches", notes: LAUNCH_NOTES, open: false },
  parameters: { gallery: { host: "leaf", layout: "fullscreen" } },
} satisfies Meta<RelevantNotesStoryProps>;
export default meta;

type Story = StoryObj<RelevantNotesStoryProps>;

export const ButtonInTopRow: Story = {};

export const ListOpenWithNotes: Story = {
  args: { open: true },
};

export const ListOpenWithNone: Story = {
  args: { status: "no-matches", notes: [], open: true },
};
