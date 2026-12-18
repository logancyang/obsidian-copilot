import type { ChatStateHost } from "@/agentMode/session/chatExtension";
import { fakeChat } from "@/agentMode/session/testing/fakeChat";
import type { BackendState, CopilotMode } from "@/agentMode/session/types";
import type { SaveMemoryCaller } from "@/agents/agentMode/saveMemoryTool";
import { AGENT_SETS, CHAT_LISTINGS, listingCases } from "@/agents/agentMode/testing/toolListings";
import {
  createUpdateInstructionTool,
  UPDATE_INSTRUCTION_TOOL_NAME,
} from "@/agents/agentMode/updateInstructionTool";
import { CustomAgentStore, type CustomAgent } from "@/agents/CustomAgentStore";
import { serializeInstructionsFile } from "@/agents/customAgentFiles";
import { setCustomAgentsAccess } from "@/agents/testing/customAgentsAccess";
import { createFakeAgentVault, type FakeAgentVault } from "@/agents/testing/fakeAgentVault";
import { setSettings } from "@/settings/model";

jest.mock("@/entitlement");

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1171";
const COCO_FILE = "copilot/teammates/coco/instructions.md";
const MAYA_FILE = "copilot/teammates/maya/instructions.md";
const COCO_PROFILE = { name: "Coco", title: "Houseplant carer", model: null };
const OLD = "Care for the houseplants.";
const NEW = "Care for the houseplants. Answer in Spanish.";
const CHANGED =
  "Changed. Follow the new instruction from now on, and tell the user in one line that you changed it.";
const NO_INSTRUCTION =
  "This chat has no instruction to change. Don't call update_instruction again.";

function session(agentSlug: string | null, mode: CopilotMode | null = "default") {
  return { agentSlug, getState: () => ({ mode: { current: mode } }) as BackendState };
}

function caller(agentSlug: string | null, mode?: CopilotMode | null): SaveMemoryCaller {
  return { session: session(agentSlug, mode), askedFrom: null } as unknown as SaveMemoryCaller;
}

function buildTool(
  store: Pick<CustomAgentStore, "getAgents" | "updateInstruction">,
  calling: SaveMemoryCaller | null = caller("coco")
) {
  return createUpdateInstructionTool({
    store,
    callerOf: (chat: ChatStateHost | null) => (chat ? calling : null),
  });
}

function rosterOf(agents: readonly CustomAgent[]) {
  return { getAgents: () => agents, updateInstruction: jest.fn() };
}

describe("updateInstructionTool", () => {
  let vault: FakeAgentVault;
  let store: CustomAgentStore;

  beforeEach(async () => {
    setSettings({ copilotFolder: "copilot" });
    await setCustomAgentsAccess("team");
    vault = createFakeAgentVault();
    vault.writeByHand(COCO_FILE, serializeInstructionsFile(COCO_PROFILE, OLD));
    vault.writeByHand(
      MAYA_FILE,
      serializeInstructionsFile({ name: "Maya", title: "Product critic", model: null }, "Critique.")
    );
    store = new CustomAgentStore(vault.app);
    await store.start();
  });

  afterEach(() => store.stop());

  describe("createUpdateInstructionTool()", () => {
    describe("listedAs()", () => {
      it(`tells the model to call it only when the latest message itself asks to change the instruction, and to save any other rule to memory (${ISSUE})`, () => {
        const listed = buildTool(store).listedAs?.(CHAT_LISTINGS["Coco's own chat"]) as unknown as {
          name: string;
          description: string;
          inputSchema: { properties: Record<string, { description: string }>; required: string[] };
        };

        expect(listed.name).toBe(UPDATE_INSTRUCTION_TOOL_NAME);
        expect(listed.description).toBe(
          'Replace your instruction with a new one. Call it only when the user\'s latest message itself asks you to change your instruction. A message that only gives you a rule or takes work off you ("from now on…", "you don\'t need to…") goes to save_memory, even when it goes against your instruction or the user had you change your instruction earlier in the chat.'
        );
        expect(listed.inputSchema.required).toEqual(["instruction"]);
        expect(listed.inputSchema.properties.instruction.description).toBe(
          "Your whole new instruction, written to you in the second person. Keep every part of the current one the user didn't ask to change."
        );
      });

      it.each(
        listingCases({
          "a Copilot chat": [],
          "Coco's own chat": ["no agent", "only Coco", "Coco and Maya", "Coco, Maya and Leo"],
          "the chat Coco runs when asked": [
            "no agent",
            "only Coco",
            "Coco and Maya",
            "Coco, Maya and Leo",
          ],
          "OpenCode's shared folder listing": ["only Coco", "Coco and Maya", "Coco, Maya and Leo"],
        })
      )(
        `$label: it is offered wherever save_memory is, an agent's own chat, the chat it runs when asked, and a folder's shared listing while any agent exists (${ISSUE})`,
        ({ chat, agents, listed }) => {
          expect(
            buildTool(rosterOf(AGENT_SETS[agents])).listedAs?.(CHAT_LISTINGS[chat])?.name ?? null
          ).toBe(listed ? UPDATE_INSTRUCTION_TOOL_NAME : null);
        }
      );

      it("leaves the tool out while custom agents aren't available", async () => {
        await setCustomAgentsAccess("free");

        expect(buildTool(store).listedAs?.(CHAT_LISTINGS["Coco's own chat"])).toBeNull();
      });
    });

    describe("call()", () => {
      it(`replaces the calling agent's instruction, keeps its name, title and model, and leaves other agents alone (${ISSUE})`, async () => {
        const maya = vault.readText(MAYA_FILE);

        const result = await buildTool(store).call({ instruction: `  ${NEW}\n\n` }, fakeChat());

        expect(result).toEqual({ text: CHANGED, isError: false });
        expect(vault.readText(COCO_FILE)).toBe(serializeInstructionsFile(COCO_PROFILE, `${NEW}\n`));
        expect(store.getAgents().find((agent) => agent.slug === "coco")).toMatchObject({
          name: "Coco",
          title: "Houseplant carer",
          instruction: `${NEW}\n`,
        });
        expect(vault.readText(MAYA_FILE)).toBe(maya);
      });

      it(`changes the asked agent's own instruction when it runs for another chat (${ISSUE})`, async () => {
        const asked = {
          session: session("maya"),
          askedFrom: session(null),
        } as unknown as SaveMemoryCaller;

        await buildTool(store, asked).call({ instruction: "Critique kindly." }, fakeChat());

        expect(store.getAgents().find((agent) => agent.slug === "maya")?.instruction).toBe(
          "Critique kindly.\n"
        );
        expect(store.getAgents().find((agent) => agent.slug === "coco")?.instruction).toBe(OLD);
      });

      it.each([
        ["the chat is in Plan mode", caller("coco", "plan")],
        [
          "the chat that asked the agent is in Plan mode",
          {
            session: session("coco"),
            askedFrom: session(null, "plan"),
          } as unknown as SaveMemoryCaller,
        ],
      ])(
        `changes nothing and says it can't in this mode when %s (${ISSUE})`,
        async (_when, calling) => {
          const result = await buildTool(store, calling).call({ instruction: NEW }, fakeChat());

          expect(result).toEqual({
            text: "Nothing changed: you can't change your instruction in this mode. Tell the user.",
            isError: false,
          });
          expect(vault.readText(COCO_FILE)).toBe(serializeInstructionsFile(COCO_PROFILE, OLD));
        }
      );

      it.each([
        ["a Copilot chat in OpenCode's shared folder, which runs as no agent", caller(null)],
        ["a chat whose agent was deleted", caller("leo")],
        ["a call Copilot can't trace to a chat", null],
      ])(`turns down %s without an error (${ISSUE})`, async (_chat, calling) => {
        const result = await buildTool(store, calling).call({ instruction: NEW }, fakeChat());

        expect(result).toEqual({ text: NO_INSTRUCTION, isError: false });
        expect(vault.readText(COCO_FILE)).toBe(serializeInstructionsFile(COCO_PROFILE, OLD));
      });

      it("flags a call without an instruction as an error and changes nothing", async () => {
        const tool = buildTool(store);

        for (const args of [{}, { instruction: " \n" }, { instruction: 3 }]) {
          await expect(tool.call(args, fakeChat())).resolves.toEqual({
            text: "instruction must be a non-empty string.",
            isError: true,
          });
        }
        expect(vault.readText(COCO_FILE)).toBe(serializeInstructionsFile(COCO_PROFILE, OLD));
      });

      it("answers that Teammates isn't available while custom agents are locked", async () => {
        await setCustomAgentsAccess("free");

        await expect(buildTool(store).call({ instruction: NEW }, fakeChat())).resolves.toEqual({
          text: "Copilot Teammates isn't available right now. Tell the user.",
          isError: false,
        });
        expect(vault.readText(COCO_FILE)).toBe(serializeInstructionsFile(COCO_PROFILE, OLD));
      });

      it("flags a failed write as an error with the reason", async () => {
        const failing = {
          getAgents: () => store.getAgents(),
          updateInstruction: jest.fn().mockRejectedValue(new Error("No agent at coco.")),
        };

        await expect(buildTool(failing).call({ instruction: NEW }, fakeChat())).resolves.toEqual({
          text: "Couldn't change your instruction: No agent at coco.",
          isError: true,
        });
      });
    });
  });
});
