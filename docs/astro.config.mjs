import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";
import { remarkPublishedDocs } from "./src/remark-published-docs.mjs";

// Existing guide routes stay stable while section links make the most important
// workflows visible without splitting their source files.
const sidebar = [
  { label: "Start here", items: [{ slug: "" }, { slug: "getting-started" }] },
  {
    label: "Copilot Plus",
    items: [
      { slug: "plus-getting-started" },
      { slug: "premium-models" },
      { slug: "copilot-teammates" },
      { slug: "connectors" },
      { slug: "ai-boost" },
      { slug: "premium-web-search" },
      { slug: "youtube" },
      { slug: "x-posts" },
      { slug: "openartifacts" },
      { label: "Plans and privacy", link: "/copilot-plus-and-self-host/" },
    ],
  },
  {
    label: "Copilot Chat",
    items: [
      { label: "Copilot Chat overview", link: "/agent-mode-and-tools/" },
      { label: "Choose an agent", link: "/agent-mode-and-tools/#choose-an-agent" },
      { label: "Skills across agents", link: "/agent-mode-and-tools/#skills-across-agents" },
      { slug: "projects" },
      { slug: "context-and-mentions" },
      { slug: "system-prompts" },
      { slug: "agents-md-examples" },
      { slug: "agent-mode-windows-setup" },
    ],
  },
  {
    label: "Everyday tools",
    items: [
      { slug: "copilot-search" },
      { slug: "custom-commands" },
      { slug: "chat-interface" },
      { slug: "relevant-notes" },
    ],
  },
  {
    label: "Models and Miyo",
    items: [
      { label: "Providers and BYOK", link: "/llm-providers/" },
      { label: "Model selection", link: "/models-and-parameters/" },
      { label: "Miyo and semantic search", link: "/vault-search-and-indexing/" },
      { slug: "miyo-setup" },
      { slug: "miyo-remote-setup" },
    ],
  },
  {
    label: "Settings",
    items: [
      { label: "Settings overview", link: "/settings/" },
      { label: "Basic", link: "/settings/#basic" },
      { label: "BYOK", link: "/settings/#byok" },
      { label: "Miyo", link: "/settings/#miyo" },
      { label: "Skills", link: "/settings/#skills" },
      { label: "Connectors", link: "/settings/#connectors" },
      { label: "Command", link: "/settings/#command" },
      { label: "Self-Host", link: "/settings/#self-host" },
      { label: "Advanced", link: "/settings/#advanced" },
    ],
  },
  {
    label: "Help and reference",
    items: [{ slug: "troubleshooting-and-faq" }, { slug: "miyo-api" }],
  },
];

export default defineConfig({
  site: "https://docs.obsidiancopilot.com",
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
      sidebar,
    }),
  ],
});
