import { cn } from "@/lib/utils";
import type { Meta, StoryObj } from "@/lib/story";
import {
  CopilotSearchDialog,
  type CopilotSearchDialogProps,
  type CopilotSearchEntry,
  type CopilotSearchGroup,
  type CopilotSearchRow,
  CopilotSearchSetupDialog,
  type CopilotSearchType,
} from "@/miyo/ui/CopilotSearchDialog";
import { Folder, MessageSquarePlus, Plus, Settings, Waypoints } from "lucide-react";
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
    score: { percent: 82, tone: "strong" },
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

function Face({ initial, className }: { initial: string; className: string }) {
  return (
    <span
      className={cn(
        "tw-flex tw-size-5 tw-items-center tw-justify-center tw-rounded-full tw-text-ui-smaller tw-font-semibold tw-text-on-accent",
        className
      )}
    >
      {initial}
    </span>
  );
}

const MAYA = <Face initial="M" className="tw-bg-[color:var(--color-orange)]" />;
const CHEN = <Face initial="C" className="tw-bg-[color:var(--color-cyan)]" />;
const COCO = <Face initial="C" className="tw-bg-[color:var(--color-pink)]" />;

function actionEntry(title: string, icon: React.ReactNode, body: string): CopilotSearchEntry {
  return {
    id: title,
    icon,
    title,
    project: null,
    archived: false,
    time: null,
    meta: "Action",
    body,
    run: () => undefined,
  };
}

function teammateEntry(title: string, icon: React.ReactNode, subtitle: string): CopilotSearchEntry {
  return {
    ...actionEntry(title, icon, `Starts a new chat with ${title}.`),
    subtitle,
    meta: `Teammate · ${subtitle}`,
  };
}

function projectEntry(title: string): CopilotSearchEntry {
  return {
    ...actionEntry(
      title,
      <Folder className="tw-size-4" />,
      `Starts a new chat in ${title} with Maya.`
    ),
    meta: "Project",
  };
}

function chatEntry(
  title: string,
  icon: React.ReactNode,
  project: string | null,
  time: string,
  meta: string,
  archived = false
): CopilotSearchEntry {
  return {
    id: title,
    icon,
    title,
    project,
    archived,
    time,
    meta,
    body: "Cut the settings tour and the second demo. That lands at 84 seconds, and the opening still has room for the before and after shot.",
    run: () => undefined,
  };
}

const ACTIONS: readonly CopilotSearchEntry[] = [
  actionEntry(
    "New chat",
    <MessageSquarePlus className="tw-size-4" />,
    "Starts a chat with Copilot."
  ),
  actionEntry(
    "New teammate",
    <Plus className="tw-size-4" />,
    "Makes a teammate with its own name, face and instruction, then starts a chat with it."
  ),
  actionEntry(
    "New project",
    <Folder className="tw-size-4" />,
    "Makes a project and starts a chat in it."
  ),
  actionEntry(
    "Open Relevant Notes",
    <Waypoints className="tw-size-4" />,
    "Shows the notes related to the note you have open."
  ),
  actionEntry("Copilot settings", <Settings className="tw-size-4" />, "Opens Copilot settings."),
];

const RECENT_CHATS: readonly CopilotSearchEntry[] = [
  chatEntry(
    "Draft the release announcement",
    CHEN,
    "Fall launch",
    "2m",
    "Chen · Fall launch · 2 minutes ago · needs you"
  ),
  chatEntry("What to cut from the launch video", MAYA, null, "12m", "Maya · 12 minutes ago"),
  chatEntry("Summarize last week's user interviews", MAYA, null, "1h", "Maya · 1 hour ago"),
  chatEntry("Pricing page copy", CHEN, "Fall launch", "3h", "Chen · Fall launch · 3 hours ago"),
  chatEntry("Offsite agenda", MAYA, null, "1d", "Maya · 1 day ago"),
  chatEntry("Q1 roadmap review", CHEN, null, "2d", "Chen · 2 days ago"),
];

const RECENTLY_EDITED: readonly CopilotSearchRow[] = [
  {
    id: "Meetings/Meeting with Kowalczyk.md",
    name: "Meeting with Kowalczyk",
    badge: null,
    folder: "Meetings",
    score: null,
  },
  {
    id: "Research/2026/Interview notes.md",
    name: "Interview notes",
    badge: null,
    folder: "Research/2026",
    score: null,
  },
  {
    id: "Planning/Q1 roadmap.md",
    name: "Q1 roadmap",
    badge: null,
    folder: "Planning",
    score: null,
  },
];

const EDIT_TIMES = ["20m", "3h", "1d", "2d", "1w", "3w"];
const RECENTLY_EDITED_WITH_TIMES: readonly CopilotSearchRow[] = RECENT_ROWS.map((row, index) => ({
  ...row,
  time: EDIT_TIMES[index],
}));

const LAUNCH_CHATS: readonly CopilotSearchEntry[] = [
  chatEntry(
    "What to cut from the launch video",
    MAYA,
    null,
    "12m",
    "Maya · 12 minutes ago · needs you"
  ),
  chatEntry("Launch video plan", CHEN, "Fall launch", "1d", "Chen · Fall launch · 1 day ago"),
  chatEntry("Launch email draft", CHEN, null, "3d", "Chen · 3 days ago", true),
  chatEntry("Launch risks review", MAYA, null, "1w", "Maya · 1 week ago"),
];

const OLDER_CHAT: CopilotSearchEntry = {
  ...chatEntry("Launch budget", MAYA, null, "2mo", "Maya · 2 months ago", true),
  body: "No preview for this chat. It was last answered in an older version of Copilot.",
  bodyFaded: true,
};

const TEAMMATES: readonly CopilotSearchEntry[] = [
  teammateEntry("Maya", MAYA, "Plans launches and keeps the schedule"),
  teammateEntry("Coco", COCO, "Writes launch posts and the newsletter"),
  teammateEntry("Chen", CHEN, "Reviews pricing and the numbers"),
];

const PROJECTS: readonly CopilotSearchEntry[] = [
  projectEntry("Fall launch"),
  projectEntry("Trip to Kyoto"),
  projectEntry("Thesis"),
];

const LAUNCH_NOTES: readonly CopilotSearchRow[] = [
  {
    id: "Launch/Launch plan.md",
    name: "Launch plan",
    badge: null,
    folder: "Launch",
    score: { percent: 92, tone: "strong" },
  },
  {
    id: "Launch/Announcement.md",
    name: "Announcement",
    badge: null,
    folder: "Launch",
    score: { percent: 88, tone: "strong" },
  },
  {
    id: "Launch/video/Shot list.md",
    name: "Shot list",
    badge: null,
    folder: "Launch/video",
    score: { percent: 71, tone: "possible" },
  },
];

const UNRANKED_LAUNCH_NOTES = [LAUNCH_NOTES[0], LAUNCH_NOTES[2], LAUNCH_NOTES[1]].map((row) => ({
  ...row,
  score: null,
}));
const BOOST_OFF = { enabled: false, onClick: () => undefined };

const TOP_FIVE_LAUNCH_NOTES: readonly CopilotSearchRow[] = [
  ...LAUNCH_NOTES,
  {
    id: "Launch/Launch checklist.md",
    name: "Launch checklist",
    badge: null,
    folder: "Launch",
    score: { percent: 64, tone: "possible" },
  },
  {
    id: "Launch/Pricing page.md",
    name: "Pricing page",
    badge: null,
    folder: "Launch",
    score: { percent: 52, tone: "possible" },
  },
];

const WITHOUT_MIYO = { boost: undefined, onSetUpMiyo: () => undefined };

const LAUNCH_GROUPS: readonly CopilotSearchGroup[] = [
  { heading: "Notes", content: { notes: LAUNCH_NOTES } },
  { heading: "Chats", content: { entries: LAUNCH_CHATS } },
  { heading: "Teammates", content: { entries: TEAMMATES.slice(1, 2) } },
  { heading: "Projects", content: { entries: PROJECTS.slice(0, 1) } },
];

function homeArgs(
  type: CopilotSearchType,
  query: string,
  groups: readonly CopilotSearchGroup[],
  previewEntry: CopilotSearchEntry | null = null
): Partial<CopilotSearchDialogProps> {
  const placeholders: Record<CopilotSearchType, string> = {
    all: "Search notes, chats and more...",
    notes: "Search notes...",
    chats: "Search chats...",
    actions: "Search actions...",
    teammates: "Search teammates...",
    projects: "Search projects...",
  };
  return {
    type,
    onTypeChange: () => undefined,
    boost:
      type === "notes" || type === "all" ? { enabled: true, onClick: () => undefined } : undefined,
    placeholder: placeholders[type],
    query,
    groups,
    previewEntry,
    rows: [],
    heading: null,
    emptyText: "No results.",
    mountPreview: previewEntry ? null : query ? mountLaunchPreview : mountSamplePreview,
  };
}

function mountLaunchPreview(pane: HTMLElement): () => void {
  const header = pane.createDiv({
    cls: "tw-mb-3 tw-truncate tw-text-ui-smaller tw-text-faint",
    text: "Launch/Launch plan.md · Modified 2 hours ago",
  });
  const body = pane.createDiv({
    cls: "markdown-preview-view markdown-rendered tw-h-auto tw-overflow-visible tw-p-0",
  });
  body.createEl("h1", { text: "Launch plan" });
  body.createEl("p", {
    text: "The fall collection launches on October 8. Maya will send the announcement as soon as the pricing page is live.",
  });
  body.createEl("h2", { text: "Before launch" });
  const tasks = body.createEl("ul");
  tasks.createEl("li", { text: "Approve the final cut of the launch video" });
  tasks.createEl("li", { text: "Check the links in the announcement" });
  return () => {
    header.remove();
    body.remove();
  };
}

function mountSamplePreview(pane: HTMLElement): () => void {
  const header = pane.createDiv({
    cls: "tw-mb-3 tw-truncate tw-text-ui-smaller tw-text-faint",
    text: "Meetings/Meeting with Kowalczyk.md · Modified 3 hours ago",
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

function applySearchFrame(element: HTMLDivElement | null) {
  element?.closest(".modal")?.addClass("copilot-search-dialog");
}

function SizedDialog(props: CopilotSearchDialogProps) {
  return (
    <div ref={applySearchFrame} className="tw-h-[min(40rem,calc(100vh-4rem))]">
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

export const MiyoNotSetUpOnMobile: StoryObj<CopilotSearchDialogProps> = {
  render: () => (
    <div ref={applySearchFrame} className="tw-h-[min(40rem,calc(100vh-4rem))]">
      <CopilotSearchSetupDialog
        placeholder="Search notes by meaning..."
        onSetUp={() => undefined}
      />
    </div>
  ),
};

export const MobileBoostOff: StoryObj<CopilotSearchDialogProps> = {
  args: {
    query: "launch",
    rows: UNRANKED_LAUNCH_NOTES,
    boost: BOOST_OFF,
    mountPreview: mountLaunchPreview,
  },
};

export const MobileBoostOn: StoryObj<CopilotSearchDialogProps> = {
  args: {
    query: "launch",
    rows: LAUNCH_NOTES,
    boost: { enabled: true, onClick: () => undefined },
    mountPreview: mountLaunchPreview,
  },
};

export const NotesWithMiyoBoostOff: StoryObj<CopilotSearchDialogProps> = {
  args: {
    ...homeArgs("notes", "launch", [{ heading: null, content: { notes: UNRANKED_LAUNCH_NOTES } }]),
    boost: BOOST_OFF,
  },
};

export const BoostOff: StoryObj<CopilotSearchDialogProps> = {
  name: "All · AI boost off",
  args: {
    ...homeArgs("all", "launch", [
      {
        heading: "Notes",
        content: { notes: UNRANKED_LAUNCH_NOTES },
      },
      ...LAUNCH_GROUPS.slice(1),
    ]),
    boost: BOOST_OFF,
  },
};

export const NewHomeAllNothingTyped: StoryObj<CopilotSearchDialogProps> = {
  args: homeArgs("all", "", [
    { heading: "Recently edited", content: { notes: RECENTLY_EDITED } },
    { heading: "Recent chats", content: { entries: RECENT_CHATS.slice(0, 4) } },
    { heading: "Actions", content: { entries: ACTIONS } },
  ]),
};

export const AllWithoutMiyo: StoryObj<CopilotSearchDialogProps> = {
  args: { ...BoostOff.args, ...WITHOUT_MIYO },
};

export const AllRecentsWithoutMiyo: StoryObj<CopilotSearchDialogProps> = {
  args: { ...NewHomeAllNothingTyped.args, ...WITHOUT_MIYO },
};

export const NewHomeAll: StoryObj<CopilotSearchDialogProps> = {
  name: "All · AI boost on",
  args: homeArgs("all", "launch", LAUNCH_GROUPS),
};

export const NewHomeAllManyNotes: StoryObj<CopilotSearchDialogProps> = {
  args: homeArgs("all", "launch", [
    { heading: "Notes", content: { notes: TOP_FIVE_LAUNCH_NOTES } },
    ...LAUNCH_GROUPS.slice(1),
  ]),
};

export const NewHomeAllStillSearching: StoryObj<CopilotSearchDialogProps> = {
  args: { ...homeArgs("all", "launch video", LAUNCH_GROUPS), loading: true },
};

export const NewHomeNotesNothingTyped: StoryObj<CopilotSearchDialogProps> = {
  args: {
    ...homeArgs("notes", "", [
      { heading: "Recently edited", content: { notes: RECENTLY_EDITED_WITH_TIMES } },
    ]),
    boost: BOOST_OFF,
    activeIndex: 1,
  },
};

export const NewHomeNotes: StoryObj<CopilotSearchDialogProps> = {
  args: homeArgs("notes", "launch", [{ heading: null, content: { notes: LAUNCH_NOTES } }]),
  render: function TurnOffBoost(args) {
    const [enabled, setEnabled] = React.useState(true);
    return (
      <SizedDialog
        {...meta.args}
        {...args}
        {...(enabled
          ? { boost: { enabled, onClick: () => setEnabled(false) } }
          : NotesWithMiyoBoostOff.args)}
      />
    );
  },
};

export const NewHomeChatsNothingTyped: StoryObj<CopilotSearchDialogProps> = {
  args: homeArgs(
    "chats",
    "",
    [{ heading: "Recent chats", content: { entries: RECENT_CHATS } }],
    RECENT_CHATS[0]
  ),
};

export const NewHomeChats: StoryObj<CopilotSearchDialogProps> = {
  args: homeArgs(
    "chats",
    "launch",
    [{ heading: null, content: { entries: LAUNCH_CHATS } }],
    LAUNCH_CHATS[0]
  ),
};

export const NewHomeActions: StoryObj<CopilotSearchDialogProps> = {
  args: homeArgs("actions", "", [{ heading: null, content: { entries: ACTIONS } }], ACTIONS[0]),
};

export const NewHomeTeammates: StoryObj<CopilotSearchDialogProps> = {
  args: {
    ...homeArgs(
      "teammates",
      "",
      [{ heading: null, content: { entries: TEAMMATES } }],
      TEAMMATES[1]
    ),
    activeIndex: 1,
  },
};

export const NewHomeProjects: StoryObj<CopilotSearchDialogProps> = {
  args: homeArgs("projects", "", [{ heading: null, content: { entries: PROJECTS } }], PROJECTS[0]),
};

export const NewHomeMiyoNotSetUp: StoryObj<CopilotSearchDialogProps> = {
  args: {
    ...NotesWithMiyoBoostOff.args,
    ...WITHOUT_MIYO,
  },
};

export const NotesNoMatches: StoryObj<CopilotSearchDialogProps> = {
  args: { ...homeArgs("notes", "zebra crossing", []), mountPreview: null },
};

export const LocalNotesNoMatches: StoryObj<CopilotSearchDialogProps> = {
  args: { ...NotesNoMatches.args, ...WITHOUT_MIYO },
};

export const ManyNotes: StoryObj<CopilotSearchDialogProps> = {
  args: homeArgs("notes", "launch", [
    {
      heading: null,
      content: {
        notes: [
          ...TOP_FIVE_LAUNCH_NOTES,
          ...Array.from({ length: 16 }, (_, index) => ({
            id: `Launch/Meetings/Week ${16 - index}.md`,
            name: `Launch review · Week ${16 - index}`,
            folder: "Launch/Meetings",
            badge: null,
            score: null,
          })),
        ],
      },
    },
  ]),
};

export const NewHomeMiyoUnavailable: StoryObj<CopilotSearchDialogProps> = {
  args: homeArgs(
    "all",
    "launch",
    [
      {
        heading: "Notes",
        content: { message: "Miyo is unavailable. Open Miyo, then search again." },
      },
      ...LAUNCH_GROUPS.slice(1),
    ],
    LAUNCH_CHATS[0]
  ),
};

export const NewHomeNothingMatches: StoryObj<CopilotSearchDialogProps> = {
  args: { ...homeArgs("all", "zebra crossing", []), mountPreview: null },
};

export const NewHomeChatWithoutPreview: StoryObj<CopilotSearchDialogProps> = {
  args: {
    ...homeArgs(
      "chats",
      "launch",
      [{ heading: null, content: { entries: [...LAUNCH_CHATS, OLDER_CHAT] } }],
      OLDER_CHAT
    ),
    activeIndex: 4,
  },
};
