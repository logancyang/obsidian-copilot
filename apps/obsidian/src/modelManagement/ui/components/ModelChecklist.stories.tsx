import type { Meta, StoryObj } from "@/lib/story";
import { ModelChecklist, type ModelChecklistProps } from "./ModelChecklist";

const meta = {
  title: "Settings/Model Checklist",
  component: ModelChecklist,
  args: {
    availableModels: [],
    selected: new Set<string>(),
    onToggle: () => {},
    onAddId: () => {},
    query: "",
    onQueryChange: () => {},
  },
  parameters: { gallery: { host: "leaf", layout: "padded" } },
} satisfies Meta<ModelChecklistProps>;
export default meta;

export const ManualEntry: StoryObj<ModelChecklistProps> = {
  args: {
    modelInputHint: "e.g. qwen/qwen3.8-27b",
    fetchError: "Endpoint did not return a model list.",
  },
};

const ROUTER_MODELS = [
  { id: "auto", displayName: "auto" },
  { id: "qwen/qwen3.8-27b", displayName: "Qwen 3.8 27B", limits: { context: 262144 } },
  { id: "small", displayName: "small" },
];

export const ContextWindowFields: StoryObj<ModelChecklistProps> = {
  args: {
    availableModels: ROUTER_MODELS,
    selected: new Set(["auto", "qwen/qwen3.8-27b"]),
    contextWindowText: {},
    onContextWindowChange: () => {},
  },
};

export const UnreadableContextWindow: StoryObj<ModelChecklistProps> = {
  args: {
    availableModels: ROUTER_MODELS,
    selected: new Set(["auto"]),
    contextWindowText: { auto: "big" },
    onContextWindowChange: () => {},
  },
};

export const DiscoveredModels: StoryObj<ModelChecklistProps> = {
  args: {
    availableModels: [
      { id: "qwen/qwen3.8-27b", displayName: "Qwen 3.8 27B" },
      { id: "text-embedding-3-small", displayName: "Text Embedding 3 Small", isEmbedding: true },
    ],
  },
};
