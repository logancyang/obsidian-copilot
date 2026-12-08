import type { Meta, StoryObj } from "@/lib/story";
import {
  NoteSearchDialog,
  type NoteSearchDialogProps,
  type NoteSearchRow,
} from "@/miyo/ui/NoteSearchDialog";
import React from "react";

const ROWS: readonly NoteSearchRow[] = [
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

function SizedDialog(props: NoteSearchDialogProps) {
  return (
    <div className="tw-h-[36rem]">
      <NoteSearchDialog {...props} />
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
    activeIndex: 0,
    loading: false,
    emptyText: "Type what the note is about.",
    modKey: "⌘",
    onQueryChange: () => undefined,
    onClear: () => undefined,
    onHighlight: () => undefined,
    onChoose: () => undefined,
  },
  parameters: {
    gallery: { host: "modal", layout: "fullscreen", modalClass: "copilot-modal-full-bleed" },
  },
} satisfies Meta<NoteSearchDialogProps>;
export default meta;

export const Results: StoryObj<NoteSearchDialogProps> = {};

export const Loading: StoryObj<NoteSearchDialogProps> = {
  args: { query: "kowalczyk freight contract renewal", loading: true },
};

export const Prompt: StoryObj<NoteSearchDialogProps> = {
  args: { query: "", rows: [] },
};

export const NoMatches: StoryObj<NoteSearchDialogProps> = {
  args: { query: "zzqx", rows: [], emptyText: "No matching notes." },
};
