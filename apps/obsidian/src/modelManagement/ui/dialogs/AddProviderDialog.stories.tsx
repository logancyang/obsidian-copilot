import type { Meta, StoryObj } from "@/lib/story";
import { AddProviderContent, type AddProviderContentProps } from "./AddProviderDialog";

const meta = {
  title: "Settings/Add a provider",
  component: AddProviderContent,
  args: {
    catalogProviders: [],
    localTemplates: [
      {
        id: "ollama",
        displayName: "Ollama",
        providerType: "openai-compatible",
        defaultBaseUrl: "http://localhost:11434/v1",
        requiresApiKey: false,
        modelInputHint: "e.g. llama3.2",
      },
    ],
    customTemplate: {
      id: "custom-openai-compatible",
      displayName: "Custom OpenAI-compatible",
      providerType: "openai-compatible",
      requiresApiKey: false,
      modelInputHint: "Enter a model ID",
    },
    onPick: () => {},
  },
  parameters: { gallery: { host: "modal", layout: "padded" } },
} satisfies Meta<AddProviderContentProps>;
export default meta;

export const WithoutCatalog: StoryObj<AddProviderContentProps> = {};
