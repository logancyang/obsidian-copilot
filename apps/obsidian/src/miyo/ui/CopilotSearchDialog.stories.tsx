import { createProductUrl, PRODUCT_URLS } from "@/lib/productLinks";
import type { Meta, StoryObj } from "@/lib/story";
import {
  CopilotSearchDialog,
  type CopilotSearchDialogProps,
  type CopilotSearchRow,
  CopilotSearchSetupDialog,
} from "@/miyo/ui/CopilotSearchDialog";
import React from "react";

const ROWS: readonly CopilotSearchRow[] = [
  {
    id: "Meetings/Meeting with Kowalczyk.md",
    name: "Meeting with Kowalczyk",
    badge: null,
    folder: "Meetings",
    score: { percent: 86, tone: "strong" },
  },
  {
    id: "People/Kowalczyk CRM.md",
    name: "Kowalczyk CRM",
    badge: null,
    folder: "People",
    score: { percent: 78, tone: "strong" },
  },
  {
    id: "People/Kowalczyk account org chart for the Baltic Freight procurement team.canvas",
    name: "Kowalczyk account org chart for the Baltic Freight procurement team",
    badge: "CANVAS",
    folder: "People",
    score: { percent: 63, tone: "possible" },
  },
  {
    id: "Docs/Finance/Q3 freight invoices.pdf",
    name: "Q3 freight invoices",
    badge: "PDF",
    folder: "Docs/Finance",
    score: { percent: 61, tone: "possible" },
  },
  {
    id: "Notes/people/@Rosa Marin.md",
    name: "@Rosa Marin",
    badge: null,
    folder: "Notes/people",
    score: { percent: 31, tone: "weak" },
  },
  { id: "Inbox.md", name: "Inbox", badge: null, folder: "", score: null },
];

const RECENT_ROWS: readonly CopilotSearchRow[] = [
  { id: "Inbox.md", name: "Inbox", badge: null, folder: "", score: null },
  {
    id: "Meetings/Meeting with Kowalczyk.md",
    name: "Meeting with Kowalczyk",
    badge: null,
    folder: "Meetings",
    score: null,
  },
  { id: "Weekly review.md", name: "Weekly review", badge: null, folder: "", score: null },
  {
    id: "Docs/Finance/Q3 freight invoices.pdf",
    name: "Q3 freight invoices",
    badge: "PDF",
    folder: "Docs/Finance",
    score: null,
  },
  {
    id: "People/Kowalczyk CRM.md",
    name: "Kowalczyk CRM",
    badge: null,
    folder: "People",
    score: null,
  },
  {
    id: "Journal/2026-12-05.md",
    name: "2026-12-05",
    badge: null,
    folder: "Journal",
    score: null,
  },
];

function mountSamplePreview(pane: HTMLElement): () => void {
  const header = pane.createDiv({
    cls: "tw-mb-3 tw-truncate tw-text-ui-smaller tw-text-faint",
    text: "Meetings/Meeting with Kowalczyk.md · Modified 3 days ago",
  });
  const body = pane.createDiv({
    cls: "markdown-preview-view markdown-rendered tw-h-auto tw-overflow-visible tw-p-0",
  });
  body.createEl("h1", { text: "Meeting with Kowalczyk" });
  body.createEl("p", { text: "Call with Anna Kowalczyk (Baltic Freight) and her ops lead." });
  body.createEl("p", {
    text: "Discussed the freight contract renewal, delivery delays in Gdansk, and next steps for the Q2 pricing tiers.",
  });
  body.createEl("h2", { text: "Action items" });
  const items = body.createEl("ul");
  items.createEl("li", { text: "Send revised volume pricing by Friday" });
  items.createEl("li", { text: "Ask ops for the Gdansk delay report" });
  return () => {
    header.remove();
    body.remove();
  };
}

function SizedDialog(props: CopilotSearchDialogProps) {
  return (
    <div className="tw-h-[36rem]">
      <CopilotSearchDialog {...props} />
    </div>
  );
}

const meta = {
  title: "Miyo/Copilot Search Dialog",
  component: SizedDialog,
  args: {
    query: "kowalczyk freight contract",
    placeholder: "Search notes by meaning...",
    rows: ROWS,
    heading: null,
    activeIndex: 0,
    loading: false,
    emptyText: "Type what the note is about.",
    modKey: "⌘",
    mountPreview: mountSamplePreview,
    onQueryChange: () => undefined,
    onClear: () => undefined,
    onHighlight: () => undefined,
    onChoose: () => undefined,
  },
  parameters: {
    gallery: { host: "modal", layout: "fullscreen", modalClass: "copilot-modal-full-bleed" },
  },
} satisfies Meta<CopilotSearchDialogProps>;
export default meta;

export const Results: StoryObj<CopilotSearchDialogProps> = {};

export const Loading: StoryObj<CopilotSearchDialogProps> = {
  args: { query: "kowalczyk freight contract renewal", loading: true },
};

export const RecentlyEdited: StoryObj<CopilotSearchDialogProps> = {
  args: { query: "", rows: RECENT_ROWS, heading: "Recently edited" },
};

export const RecentlyEditedWhileFirstQueryLoads: StoryObj<CopilotSearchDialogProps> = {
  args: {
    query: "kowalczyk",
    rows: RECENT_ROWS,
    heading: "Recently edited",
    loading: true,
  },
};

export const Prompt: StoryObj<CopilotSearchDialogProps> = {
  args: { query: "", rows: [], mountPreview: null },
};

export const NoMatches: StoryObj<CopilotSearchDialogProps> = {
  args: { query: "zzqx", rows: [], mountPreview: null, emptyText: "No matching notes." },
};

function SizedSetupDialog({ remote }: { remote: boolean }) {
  return (
    <div className="tw-h-[36rem]">
      <CopilotSearchSetupDialog
        placeholder="Search notes by meaning..."
        remote={remote}
        miyoDownloadUrl={createProductUrl(PRODUCT_URLS.MIYO, "miyo_note_search_dialog")}
        onSetUp={() => undefined}
      />
    </div>
  );
}

export const MiyoNotSetUp: StoryObj<CopilotSearchDialogProps> = {
  render: () => <SizedSetupDialog remote={false} />,
};

export const MiyoNotSetUpOnMobile: StoryObj<CopilotSearchDialogProps> = {
  render: () => <SizedSetupDialog remote />,
};
