import { CopilotHomeFrame, CopilotHomeLayout } from "@/agentMode/ui/home/CopilotHomeFrame";
import { HomeComposerFixture, LandingFixture } from "@/agentMode/ui/testing/homeLine";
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
import { homeHeader } from "@/agentMode/ui/testing/homeTopRow";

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
  entry("Launch/Pricing page.md", 0.824, { hasOutgoingLinks: true, hasBacklinks: true }),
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
      <div className="tw-min-h-0 tw-flex-1 tw-overflow-y-auto">
        <div className="tw-p-2">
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
        header={homeHeader(
          <RelevantNotesListButton onOpenPane={() => {}} container={null}>
            <RelevantNotesList status={status} notes={notes} />
          </RelevantNotesListButton>
        )}
      >
        <LandingFixture>
          <CopilotHomeLayout
            centered
            input={<HomeComposerFixture text="Ask Maya anything • @ to add context" />}
            below={null}
          />
        </LandingFixture>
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

export const HomeBesideOpenPane: Story = {
  render: () => (
    <div className="tw-grid tw-size-full tw-grid-cols-2 tw-divide-x">
      <RelevantNotesList {...meta.args} />
      <RelevantNotesStory {...meta.args} />
    </div>
  ),
};
