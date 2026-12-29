# API keys and local models

Already pay for OpenAI or OpenRouter, or run Ollama on your computer? Add it
here and use it in OpenCode and Quick Chat. Adding a key does not change the
models Claude Code or Codex give you.

Settings show where each source sends your requests. Hover the small icon next to a provider name: a lock for Copilot Plus ("Brevilabs servers (US)"), a desktop for a server on this computer or your local network, and a cloud for any other service. The Claude Code and Codex tabs in Agent settings show the same icon next to the agent name, for example "Amazon Bedrock" when your Claude Code settings turn on Bedrock.

## Choose a model source

| Model source                        | Quick Chat | Copilot Chat                               | Who handles your prompt                                           |
| ----------------------------------- | ---------- | ------------------------------------------ | ----------------------------------------------------------------- |
| **Copilot-hosted models**           | Yes        | OpenCode                                   | Brevilabs and the enterprise model provider used for that model   |
| **Your API key or endpoint (BYOK)** | Yes        | OpenCode, when the provider is shown there | The provider you set up, or your local endpoint for a local model |
| **Models reported by OpenCode**     | No         | OpenCode                                   | The provider behind that OpenCode model                           |
| **Claude Code account**             | No         | Claude                                     | Anthropic, under your Claude Code login or environment            |
| **Codex account**                   | No         | Codex                                      | OpenAI, under your Codex or ChatGPT account, through `codex-acp`  |

Models reported by OpenCode are routed to their backing provider. Free
OpenCode Zen models show a warning because that provider may log or train on
prompts; review its terms before sending sensitive content.

## Copilot-hosted models

A Copilot Plus license, including the Plus that comes with Supporter, provides
Copilot-hosted models. You do not need an API key from an AI provider. Enter
your license under **Settings → Copilot → Basic → Copilot Plus → Enter a key**,
then select **Apply**.

Without a license, Copilot models appear with a lock. Click a locked row or its
lock icon in a model picker or model settings to open the
[pricing page](https://obsidiancopilot.com/pricing). This does not select or
enable a model; a license is still required to use it.

Licensed models can appear in both places:

- **Basic → Agents → Quick Chat** for regular Copilot chat on desktop, or **Basic → Quick Chat models** on mobile.
- **Basic → Agents → OpenCode** for Copilot Chat.

They do not appear under Claude or Codex, because those agents use their own
accounts and models. The available Copilot lineup changes over time, so use the
model lists in settings as the source of truth.

Copilot-hosted models are cloud services, not local models. Brevilabs's servers
and its vetted enterprise model providers process the full request. Copilot's
privacy policy says request content is processed transiently, not retained, and
not used for training. See the
[privacy policy](https://www.obsidiancopilot.com/en/privacy) for details.

## Bring your own key (BYOK)

BYOK lets you connect Copilot directly to an AI provider, a compatible gateway,
or a model server on your computer. For cloud providers, usage and billing stay
with that provider.

1. Open **Settings → Copilot → BYOK**.
2. Click **Add a provider**.
3. Choose a provider, **Ollama**, **LM Studio**, or **Add a custom provider**.
4. Enter the **API key** and **Base URL** when required.
5. Select or enter at least one model, optionally click **Test**, then click
   **Save**.

Each time you open **BYOK**, Copilot checks your configured providers again. A small
“Verifying providers…” indicator appears while checks run, and each provider updates
as its check finishes. **Verified** means the provider passed its connection or key
check. **No key** or **Invalid key** means you should configure that provider again.
**Check failed** can also mean a connection or rate-limit problem; hover over the
badge for details and reopen the tab to retry. Saving provider changes also refreshes
these checks. A successful check does not guarantee access to every model.

The provider list and model catalog are loaded in the app, so this guide does
not keep a fixed provider or model count. If the endpoint cannot list its
models, you can enter a model ID yourself.

New chat models are enabled for Quick Chat and OpenCode by default. You can
curate each list independently:

- **Basic → Agents → Quick Chat** controls **Quick Chat models** and its
  **Default model**.
- **Basic → Agents → OpenCode** controls the models OpenCode can use and its
  **Default model**.

For enabled, routable models, Copilot passes the saved key and any custom
endpoint override to OpenCode when it starts. A model that OpenCode cannot route
is left out of the OpenCode list, but may still work in Quick Chat.

### Change or remove a provider

Expand a provider in **BYOK** to see its models.

- The menu on its row has **Edit** and **Remove**. **Remove** deletes the provider, its key and its models.
- The remove button beside a model deletes that model only.

Use **Search providers** to find a provider or model in a long list.

### Local and custom endpoints

Inside **BYOK → Add a provider**, choose **Ollama** or **LM Studio** from the
**Self-host** group to use their local OpenAI-compatible servers. This does not
require a Self-Host license. Their API key is optional, and Copilot fills in the
usual local URL:

- Ollama: `http://localhost:11434/v1`
- LM Studio: `http://localhost:1234/v1`

For a provider added with the **Ollama** choice, Copilot also reads each model's
context window from Ollama: the `num_ctx` set in the model's Modelfile, or
otherwise the longest context the model supports. OpenCode then sizes the
conversation to that limit instead of a generic default. Edit and save the
provider to pick up a limit you changed in Ollama. An Ollama server added
as a custom provider keeps the default; remove it
and add it again with the **Ollama** choice to use each model's own limit.

Start the local server before testing the provider. For another compatible
service or proxy, choose **Add a custom provider** and enter its base URL and
model ID. The API key is optional; add one when the endpoint requires
authentication. Model discovery uses the endpoint's `/v1/models` response, but
you can always enter an exact model ID before searching the discovered list.

For Ollama, LM Studio, and custom providers, each selected model has a context
window field: how many tokens fit in one chat. It shows the size the endpoint
reports in grey. If it shows **Not set**, enter your provider's limit, such as
`128000` or `128k`; otherwise OpenCode assumes 200,000 tokens, and a long chat
can fail with a context limit error. A size you enter is used instead of the
reported one. Empty the field to go back. Save the provider, then choose
**Reload** in an open chat. This also gets a chat going again that already
stopped at the limit.

When the base URL is the endpoint of a provider in the **Add a provider** list,
its models get that provider's details, such as image support. Edit and save the
provider to refresh the details of models it already has. OpenCode sends images
only to models known to support them.

If **Test** succeeds but Quick Chat cannot send a message, edit the provider
and turn on **Enable CORS**. Responses then appear after completion instead of
streaming token by token. For LM Studio, you can enable CORS in LM Studio to
keep streaming instead.

## Claude Code and Codex accounts

Claude and Codex are agents, not BYOK providers:

- **Claude** inherits authentication and models from the Claude Code CLI. Its
  usage follows your Claude Code account or CLI environment.
- **Codex** inherits authentication and models from the Codex CLI through the
  Codex ACP adapter. Its usage follows your OpenAI account or ChatGPT plan.

Copilot discovers the models reported by each agent and lets you enable them
under **Basic → Agents → Claude** or **Basic → Agents → Codex**. Those models
stay inside their respective agents; they do not become Quick Chat or OpenCode
models.

An OpenAI API key is different from a ChatGPT subscription, just as an
Anthropic API key is different from a Claude Code subscription. Use **BYOK** for
API access and the matching agent setup for subscription access.

## Where keys are stored

Copilot stores provider API keys and the Copilot license key in this device's
**Obsidian Keychain**, not in the vault's `data.json`. The Keychain is
device-specific, so syncing a vault does not copy its credentials to another
computer.

To remove a provider's key, delete that provider in **Settings → Copilot →
BYOK**.

## Related

- [Get started with your own API key or subscription](getting-started.md)
- [Copilot Chat](agent-mode-and-tools.md)
- [Choose models and effort](models-and-parameters.md)
- [Premium models](premium-models.md)
- [Set up your agents](agents.md)
- [Plans and privacy](copilot-plus-and-self-host.md)
