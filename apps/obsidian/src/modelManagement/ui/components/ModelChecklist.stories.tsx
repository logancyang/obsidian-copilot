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

export const DiscoveredModels: StoryObj<ModelChecklistProps> = {
  args: {
    availableModels: [
      { id: "qwen/qwen3.8-27b", displayName: "Qwen 3.8 27B" },
      { id: "text-embedding-3-small", displayName: "Text Embedding 3 Small", isEmbedding: true },
    ],
  },
};

export const CustomModelInputTypes: StoryObj<ModelChecklistProps> = {
  args: {
    availableModels: [
      {
        id: "llava:13b",
        displayName: "llava:13b",
        modalities: { input: ["text", "image", "pdf"] },
      },
      { id: "qwen3:8b", displayName: "qwen3:8b" },
      { id: "mistral:7b", displayName: "mistral:7b" },
    ],
    selected: new Set(["llava:13b", "qwen3:8b"]),
    attachmentEditableIds: new Set(["llava:13b", "qwen3:8b", "mistral:7b"]),
    onReadsAttachmentsChange: () => {},
  },
};
