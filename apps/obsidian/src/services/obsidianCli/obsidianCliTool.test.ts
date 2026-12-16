import {
  type ObsidianCliProcessResult,
  runObsidianCliArgs,
} from "@/services/obsidianCli/ObsidianCliClient";
import { resolveObsidianCliPath } from "@/services/obsidianCli/obsidianCliPath";
import {
  createObsidianCliCall,
  OBSIDIAN_CLI_TOOL,
  runInRunningObsidian,
} from "@/services/obsidianCli/obsidianCliTool";

jest.mock("@/services/obsidianCli/ObsidianCliClient", () => ({ runObsidianCliArgs: jest.fn() }));
jest.mock("@/services/obsidianCli/obsidianCliPath", () => ({ resolveObsidianCliPath: jest.fn() }));
jest.mock("@/utils/desktopRuntime", () => ({
  requireNodeModule: () => ({ homedir: () => "/Users/me" }),
}));

const ISSUE_833 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/833";
const ISSUE_4933 = "https://github.com/logancyang/obsidian-copilot/issues/4933";
const ISSUE_1032 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1032";

function processResult(update: Partial<ObsidianCliProcessResult> = {}): ObsidianCliProcessResult {
  return {
    command: "backlinks",
    args: [],
    binary: "obsidian-cli",
    attemptedBinaries: ["obsidian-cli"],
    ok: true,
    stdout: "",
    stderr: "",
    exitCode: 0,
    errorCode: null,
    signal: null,
    durationMs: 5,
    ...update,
  };
}

function setup(
  result: ObsidianCliProcessResult | Error = processResult(),
  pathExists: (path: string) => Promise<boolean> = async () => false
) {
  const run = jest.fn((_command: string, _args: string[]) =>
    result instanceof Error ? Promise.reject(result) : Promise.resolve(result)
  );
  const call = createObsidianCliCall({
    getVaultName: () => "My Vault",
    hostPluginId: "copilot",
    pathExists,
    run,
  });
  return { call, run };
}

describe("obsidianCliTool", () => {
  describe("OBSIDIAN_CLI_TOOL", () => {
    it(`explains template placeholders and forbids ending the host session in its description (${ISSUE_833})`, () => {
      expect(OBSIDIAN_CLI_TOOL.description).toContain(
        "fills {{title}} with the new file name without extension and {{date}}/{{time}} with now"
      );
      expect(OBSIDIAN_CLI_TOOL.description).toContain(
        "Never reload or restart Obsidian, or reload, disable or uninstall Copilot"
      );
      expect(OBSIDIAN_CLI_TOOL.description).not.toMatch(/escalat|sandbox/i);
    });
  });

  describe("createObsidianCliCall()", () => {
    it("runs the command against the hosting vault and returns its output", async () => {
      const { call, run } = setup(processResult({ stdout: "Notes/A.md\nNotes/B.md\n" }));

      await expect(
        call({ args: ["backlinks", "path=Projects/Plan.md", "format=json"] })
      ).resolves.toEqual({ text: "Notes/A.md\nNotes/B.md", isError: false });
      expect(run).toHaveBeenCalledWith("backlinks", [
        "vault=My Vault",
        "backlinks",
        "path=Projects/Plan.md",
        "format=json",
      ]);
    });

    it("reports a command with no output as such instead of an empty reply", async () => {
      const { call } = setup(processResult({ stdout: "\n" }));

      await expect(call({ args: ["daily:append", "content=Hi"] })).resolves.toEqual({
        text: "(no output)",
        isError: false,
      });
    });

    it.each([
      ["no args", {}],
      ["an empty list", { args: [] }],
      ["a non-string arg", { args: ["tabs", 3] }],
      ["only a vault", { args: ["vault=Other"] }],
    ])("rejects %s without running the CLI", async (_case, input) => {
      const { call, run } = setup();

      expect((await call(input)).isError).toBe(true);
      expect(run).not.toHaveBeenCalled();
    });

    it(`drops an agent's own vault= so the CLI always targets the hosting vault (${ISSUE_833})`, async () => {
      const { call, run } = setup();

      await call({ args: ['vault="Other Vault"', "tabs", "ids"] });
      expect(run).toHaveBeenCalledWith("tabs", ["vault=My Vault", "tabs", "ids"]);
    });

    it(`strips shell quotes around a parameter value, since args reach the CLI without a shell (${ISSUE_833})`, async () => {
      const { call, run } = setup();

      await call({ args: ["create", 'path="Daily/My Note.md"', "template='Daily'", "open"] });
      expect(run).toHaveBeenCalledWith("create", [
        "vault=My Vault",
        "create",
        "path=Daily/My Note.md",
        "template=Daily",
        "open",
      ]);
    });

    it(`keeps quotes that belong to a value, such as string literals in eval code (${ISSUE_833})`, async () => {
      const { call, run } = setup();

      await call({ args: ["eval", "code='a' + 'b'", 'content="say "hi""'] });
      expect(run).toHaveBeenCalledWith("eval", [
        "vault=My Vault",
        "eval",
        "code='a' + 'b'",
        'content="say "hi""',
      ]);
    });

    it.each([
      [["reload"]],
      [["restart"]],
      [["plugins:restrict", "on"]],
      [["plugin:disable", "id=copilot"]],
      [["plugin:reload", 'id="copilot"']],
      [["plugin:uninstall", "id=copilot"]],
      [["command", "id=app:reload"]],
    ])(`refuses %j, which would end the chat hosting the agent (${ISSUE_833})`, async (args) => {
      const { call, run } = setup();

      const result = await call({ args });
      expect(result.isError).toBe(true);
      expect(result.text).toContain("would reload Obsidian or turn off Copilot");
      expect(run).not.toHaveBeenCalled();
    });

    it.each([
      [["plugins:restrict"]],
      [["plugin:reload", "id=dataview"]],
      [["command", "id=app:toggle-left-sidebar"]],
    ])("runs %j, which leaves the host session alone", async (args) => {
      const { call, run } = setup();

      expect((await call({ args })).isError).toBe(false);
      expect(run).toHaveBeenCalled();
    });

    it(`reports a move failure if its source remains and the destination parent is missing (${ISSUE_4933})`, async () => {
      const text = "The destination could not be reached";
      const pathExists = jest.fn(async (path: string) => path === "Note.md");
      const { call } = setup(processResult({ stdout: text }), pathExists);

      await expect(call({ args: ["move", "path=Note.md", "to=Missing/Note.md"] })).resolves.toEqual(
        { text, isError: true }
      );
      expect(pathExists.mock.calls).toEqual([["Note.md"], ["Note.md"], ["Missing"]]);
    });

    it(`honors a successful move that creates its destination parent (${ISSUE_4933})`, async () => {
      const text = "Moved: Note.md -> Archive/Note.md";
      const pathExists = jest.fn(async (path: string) => path === "Archive");
      pathExists.mockResolvedValueOnce(true);
      const { call } = setup(processResult({ stdout: text }), pathExists);

      await expect(call({ args: ["move", "path=Note.md", "to=Archive/Note.md"] })).resolves.toEqual(
        { text, isError: false }
      );
    });

    it.each([
      ["path=Notes/Note.md", "to=Notes/Note.md"],
      ["path=Note.md", "to=Archive"],
      ["file=Note", "to=Archive/Note.md"],
      ["to=Archive/Note.md"],
      ["path=Note.md", "to=../Archive/Note.md"],
      ["path=Note.md", "to=/Archive/Note.md"],
      ["path=Note.md", "to=C:/Archive/Note.md"],
      ["path=Note.md", "to=Archive/Note.md", "to=Elsewhere/Note.md"],
    ])(
      `leaves ambiguous paths and legitimate no-ops to the CLI: %j (${ISSUE_4933})`,
      async (...args) => {
        const text = "CLI response";
        const pathExists = jest.fn(async () => true);
        const { call } = setup(processResult({ stdout: text }), pathExists);

        await expect(call({ args: ["move", ...args] })).resolves.toEqual({ text, isError: false });
        expect(pathExists).not.toHaveBeenCalled();
      }
    );

    it(`keeps CLI status if a vault lookup is unavailable (${ISSUE_4933})`, async () => {
      const text = "CLI response";
      const pathExists = jest.fn(async (): Promise<boolean> => {
        throw new Error("Unavailable");
      });
      pathExists.mockResolvedValueOnce(true);
      const { call } = setup(processResult({ stdout: text }), pathExists);

      await expect(call({ args: ["move", "path=Note.md", "to=Archive/Note.md"] })).resolves.toEqual(
        { text, isError: false }
      );
    });

    it(`does not interpret note content as a move failure (${ISSUE_4933})`, async () => {
      const text = "Error: ENOENT: no such file or directory, rename";
      const { call } = setup(processResult({ stdout: text }));

      await expect(call({ args: ["read", "path=Debug.md"] })).resolves.toEqual({
        text,
        isError: false,
      });
    });

    it("returns the CLI's own message with its exit status when the command fails", async () => {
      const { call } = setup(
        processResult({ ok: false, exitCode: 1, stdout: 'Error: File "Nope.md" not found.' })
      );

      await expect(call({ args: ["read", "path=Nope.md"] })).resolves.toEqual({
        text: 'The Obsidian CLI failed (1). Error: File "Nope.md" not found.',
        isError: true,
      });
    });

    it("reports a CLI that could not be started", async () => {
      const { call } = setup(
        new Error("Obsidian CLI commands are only supported in desktop Obsidian.")
      );

      await expect(call({ args: ["tabs"] })).resolves.toEqual({
        text: "The Obsidian CLI could not run: Obsidian CLI commands are only supported in desktop Obsidian.",
        isError: true,
      });
    });

    it("returns the CLI's output and SIGTERM as an error when the call is killed at its timeout", async () => {
      const { call } = setup(
        processResult({ ok: false, exitCode: null, signal: "SIGTERM", stdout: "partial" })
      );

      await expect(call({ args: ["search", "query=6747"] })).resolves.toEqual({
        text: "The Obsidian CLI failed (SIGTERM). partial",
        isError: true,
      });
    });

    it(`cuts output over 32,000 bytes at a marked point, since Codex drops the middle of longer MCP output (${ISSUE_833})`, async () => {
      const { call } = setup(processResult({ stdout: "é".repeat(20_000) }));

      const { text } = await call({ args: ["files"] });
      expect(text.startsWith("é".repeat(16_000) + "\n\n[Output cut at 32000 bytes.")).toBe(true);
    });

    it(`reports cut output as an error, so an agent doesn't parse a partial listing as complete (${ISSUE_1032})`, async () => {
      const { call } = setup(processResult({ stdout: "x".repeat(32_001) }));

      expect((await call({ args: ["unresolved", "verbose", "format=json"] })).isError).toBe(true);
    });

    it("keeps output of exactly 32,000 bytes whole and successful", async () => {
      const output = "x".repeat(32_000);
      const { call } = setup(processResult({ stdout: output }));

      await expect(call({ args: ["files"] })).resolves.toEqual({ text: output, isError: false });
    });
  });

  describe("runInRunningObsidian()", () => {
    it("runs the terminal CLI that ships beside the running Obsidian", async () => {
      jest.mocked(resolveObsidianCliPath).mockReturnValue("/Apps/Obsidian.app/MacOS/obsidian-cli");
      jest.mocked(runObsidianCliArgs).mockResolvedValue(processResult());

      await runInRunningObsidian("tabs", ["vault=V", "tabs"]);
      expect(runObsidianCliArgs).toHaveBeenCalledWith("tabs", ["vault=V", "tabs"], {
        binary: "/Apps/Obsidian.app/MacOS/obsidian-cli",
      });
    });

    it("falls back to the CLI's default binary search when no bundled CLI is found", async () => {
      jest.mocked(resolveObsidianCliPath).mockReturnValue(null);
      jest.mocked(runObsidianCliArgs).mockResolvedValue(processResult());

      await runInRunningObsidian("tabs", ["vault=V", "tabs"]);
      expect(runObsidianCliArgs).toHaveBeenCalledWith("tabs", ["vault=V", "tabs"], {
        binary: undefined,
      });
    });
  });
});
