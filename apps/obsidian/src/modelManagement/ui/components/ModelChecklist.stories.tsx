import type { Meta, StoryObj } from "@/lib/story";
import { ModelChecklist, type ModelChecklistProps } from "./ModelChecklist";

const meta = {
  title: "Settings/Model Checklist",
  component: ModelChecklist,
  args: {
    availableModels: [],
    selected: new Set<string>(),
    onToggle: () => {},
    onAddId: async () => true,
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

const OLLAMA_MODELS = [
  {
    id: "gemma4-obsidian:latest",
    displayName: "gemma4-obsidian:latest",
    limits: { context: 12288 },
  },
  { id: "llama3.2:latest", displayName: "llama3.2:latest", limits: { context: 131072 } },
];

export const TypedNameMatched: StoryObj<ModelChecklistProps> = {
  args: {
    availableModels: OLLAMA_MODELS,
    selected: new Set(["gemma4-obsidian:latest"]),
    addNote: "“gemma4-obsidian” is gemma4-obsidian:latest in Ollama. It is selected below.",
  },
};

export const TypedNameMissing: StoryObj<ModelChecklistProps> = {
  args: {
    availableModels: OLLAMA_MODELS,
    addError:
      "Ollama has no model named “gema4”. Check the name, or add the model to Ollama first.",
  },
};

export const CheckingTypedName: StoryObj<ModelChecklistProps> = {
  args: { availableModels: OLLAMA_MODELS, adding: true },
};

export const DiscoveredModels: StoryObj<ModelChecklistProps> = {
  args: {
    availableModels: [
      { id: "qwen/qwen3.8-27b", displayName: "Qwen 3.8 27B" },
      { id: "text-embedding-3-small", displayName: "Text Embedding 3 Small", isEmbedding: true },
    ],
  },
};
