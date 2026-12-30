import { EditProjectForm, type EditProjectFormProps } from "@/projects/ui/EditProjectModal";
import type { Meta, StoryObj } from "@/lib/story";
import { LinkedSection, type LinkedMatchRow } from "@/projects/ui/ProjectFilesView";
import React from "react";

const noop = (): void => {};

const LINKED_MATCHES: LinkedMatchRow[] = [
  { kind: "tag", pattern: "#launch", label: "#launch", count: 12, notes: null },
];

const LINKED_CONTEXT = (
  <LinkedSection
    onLink={noop}
    rows={[
      {
        pattern: "Research/Interviews/",
        node: { kind: "folder", path: "Research/Interviews", name: "Interviews", children: null },
        parent: "Research/",
        missing: false,
      },
      {
        pattern: "[[Launch brief]]",
        node: { kind: "file", path: "Briefs/Launch brief.md", name: "Launch brief.md" },
        parent: "Briefs/",
        missing: false,
      },
    ]}
    matches={LINKED_MATCHES}
    urls={[{ id: "site", url: "https://example.com/pricing", type: "web" }]}
    onUnlink={noop}
    onOpenUrl={noop}
    onUnlinkUrl={noop}
    onToggleFolder={noop}
    onOpenFile={noop}
    onShowFileMenu={noop}
    onDragFile={noop}
  />
);

const NOTHING_LINKED = (
  <LinkedSection
    onLink={noop}
    rows={[]}
    matches={[]}
    urls={[]}
    onUnlink={noop}
    onOpenUrl={noop}
    onUnlinkUrl={noop}
    onToggleFolder={noop}
    onOpenFile={noop}
    onShowFileMenu={noop}
    onDragFile={noop}
  />
);

const meta = {
  title: "Agent Mode/Edit Project Dialog",
  component: EditProjectForm,
  args: {
    name: "Fall product launch",
    description: "Plan the launch, track open questions and draft the announcement",
    instructions:
      "Start each draft's file name with the date and link each one to the launch brief. Ask before editing notes outside the project folder.",
    showNameError: false,
    isSubmitting: false,
    onNameChange: () => {},
    onNameBlur: () => {},
    onDescriptionChange: () => {},
    onInstructionsChange: () => {},
    onSave: () => {},
    onCancel: () => {},
  },
  parameters: { gallery: { host: "modal", layout: "padded" } },
} satisfies Meta<EditProjectFormProps>;
export default meta;

export const Filled: StoryObj<EditProjectFormProps> = {};

export const LinkedContext: StoryObj<EditProjectFormProps> = {
  args: { context: LINKED_CONTEXT },
};

export const NothingLinked: StoryObj<EditProjectFormProps> = {
  args: { context: NOTHING_LINKED },
};

export const MissingName: StoryObj<EditProjectFormProps> = {
  args: { name: "", showNameError: true },
};

export const Saving: StoryObj<EditProjectFormProps> = {
  args: { isSubmitting: true },
};

export const WithoutProjectFolder: StoryObj<EditProjectFormProps> = {
  args: { instructions: null },
};
