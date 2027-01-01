import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";
import starlightLlmsTxt from "starlight-llms-txt";
import { remarkPublishedDocs } from "./src/remark-published-docs.mjs";

// Existing guide routes stay stable while section links make the most important
// workflows visible without splitting their source files.
const sidebar = [
  {
    label: "Start here",
    items: [{ slug: "" }, { slug: "plus-getting-started" }, { slug: "getting-started" }],
  },
  {
    label: "Copilot Plus",
    items: [
      { slug: "premium-models" },
      { slug: "copilot-teammates" },
      { slug: "connectors" },
      { slug: "ai-boost" },
      { slug: "premium-web-search" },
      { slug: "youtube" },
      { slug: "x-posts" },
      { slug: "openartifacts" },
      { slug: "ai-chat-status" },
      { slug: "copilot-plus-and-self-host" },
    ],
  },
  {
    label: "Copilot Chat",
    items: [
      { label: "Overview", link: "/agent-mode-and-tools/" },
      { slug: "agents" },
      { slug: "agent-mode-windows-setup" },
      { slug: "models-and-parameters" },
      { slug: "permissions" },
      { slug: "review-changes" },
      { slug: "context-and-mentions" },
      { slug: "projects" },
      { slug: "skills" },
      { slug: "system-prompts" },
      { slug: "agents-md-examples" },
      { slug: "saved-chats" },
    ],
  },
  {
    label: "Quick Chat and commands",
    items: [{ slug: "chat-interface" }, { slug: "custom-commands" }],
  },
  {
    label: "Search and Miyo",
    items: [
      { slug: "copilot-search" },
      { slug: "relevant-notes" },
      { label: "Miyo", link: "/vault-search-and-indexing/" },
      { slug: "miyo-setup" },
      { slug: "miyo-remote-setup" },
      { slug: "miyo-api" },
    ],
  },
  {
    label: "Your own models and services",
    items: [
      { slug: "llm-providers" },
      { slug: "ollama" },
      { slug: "lm-studio" },
      { slug: "local-model-with-copilot" },
      { slug: "self-host" },
    ],
  },
  { label: "Help", items: [{ slug: "troubleshooting-and-faq" }] },
];

export default defineConfig({
  site: "https://docs.obsidiancopilot.com",
  redirects: { "/settings": "/" },
  markdown: { remarkPlugins: [remarkPublishedDocs] },
  integrations: [
    starlight({
      title: "Copilot for Obsidian",
      markdown: { processedDirs: ["."] },
      favicon: "/favicon.svg",
      logo: {
        dark: "./src/assets/copilot-mark-cream.svg",
        light: "./src/assets/copilot-icon-dark.svg",
        alt: "",
      },
      components: {
        Head: "./src/components/Head.astro",
      },
      plugins: [
        starlightLlmsTxt({
          projectName: "Copilot for Obsidian",
          description:
            "Copilot is an Obsidian plugin with two chats. In Copilot Chat, on desktop, an agent (OpenCode, Claude or Codex) works in your vault. Quick Chat talks to a chat model on desktop and mobile. Copilot Plus adds premium models, Copilot Teammates, connectors, AI boost search, premium web search, reading YouTube videos and X posts, and sharing agent work on OpenArtifacts.",
          exclude: ["miyo-api"],
          demote: ["miyo-api"],
          customSelectors: { all: [".sl-anchor-link"] },
        }),
      ],
      sidebar,
    }),
  ],
});
