import { Platform } from "obsidian";
import { isObsidianCliEnabled, runObsidianCliArgs } from "@/services/obsidianCli/ObsidianCliClient";

type ExecError = Error & { code?: string | number | null; signal?: string | null };

type MockExecCallback = (error: ExecError | null, stdout: string, stderr: string) => void;

type MockExecArgs = [
  binary: string,
  args: string[],
  options: { timeout?: number; maxBuffer?: number; windowsHide?: boolean },
  callback: MockExecCallback,
];

interface TestRequireContainer {
  require?: (id: string) => unknown;
}

const MACOS_BINARY = "/Applications/Obsidian.app/Contents/MacOS/obsidian";
const MACOS_CAPITALIZED_BINARY = "/Applications/Obsidian.app/Contents/MacOS/Obsidian";

function execError(code: string | number, message = "spawn failed"): ExecError {
  return Object.assign(new Error(message), { code });
}

interface MockChild {
  killed: boolean;
}

function installExecFile(
  implementation: (binary: string, callback: MockExecCallback) => MockChild | void
): jest.Mock<MockChild, MockExecArgs> {
  const execFileMock = jest.fn<MockChild, MockExecArgs>(
    (binary, _args, _options, callback) => implementation(binary, callback) ?? { killed: false }
  );
  (window as unknown as TestRequireContainer).require = jest.fn((id: string) =>
    id === "child_process" ? { execFile: execFileMock } : {}
  );
  return execFileMock;
}

describe("ObsidianCliClient", () => {
  let originalRequire: ((id: string) => unknown) | undefined;

  beforeEach(() => {
    const platform = Platform as unknown as { isDesktopApp?: boolean; isDesktop?: boolean };
    platform.isDesktopApp = true;
    originalRequire = (window as unknown as TestRequireContainer).require;
  });

  afterEach(() => {
    const container = window as unknown as TestRequireContainer;
    if (originalRequire) {
      container.require = originalRequire;
    } else {
      delete container.require;
    }
    jest.clearAllMocks();
  });

  describe("isObsidianCliEnabled()", () => {
    function installCliToggle(reply: unknown): jest.Mock {
      const sendSync = jest.fn(() => reply);
      (window as unknown as TestRequireContainer).require = jest.fn((id: string) =>
        id === "electron" ? { ipcRenderer: { sendSync } } : {}
      );
      return sendSync;
    }

    it("reads Obsidian's command line interface toggle without changing it (https://github.com/Brevilabs/obsidian-copilot-private/issues/726)", () => {
      const sendSync = installCliToggle(true);

      expect(isObsidianCliEnabled()).toBe(true);
      expect(sendSync).toHaveBeenCalledWith("cli", null);
    });

    it("returns false while the toggle is off", () => {
      installCliToggle(false);

      expect(isObsidianCliEnabled()).toBe(false);
    });

    it("returns false on Obsidian releases that do not answer the toggle message (https://github.com/Brevilabs/obsidian-copilot-private/issues/726)", () => {
      installCliToggle(undefined);

      expect(isObsidianCliEnabled()).toBe(false);
    });
  });

  describe("runObsidianCliArgs()", () => {
    it("passes the given args to the given binary unchanged and returns the process output", async () => {
      const execFileMock = installExecFile((_binary, callback) => callback(null, "1 tab", ""));

      const result = await runObsidianCliArgs("tabs", ["vault=My Vault", "tabs", "ids"], {
        binary: "/Apps/Obsidian.app/Contents/MacOS/obsidian-cli",
      });

      expect(result).toMatchObject({
        ok: true,
        command: "tabs",
        args: ["vault=My Vault", "tabs", "ids"],
        stdout: "1 tab",
        stderr: "",
        exitCode: 0,
      });
      expect(execFileMock.mock.calls[0].slice(0, 2)).toEqual([
        "/Apps/Obsidian.app/Contents/MacOS/obsidian-cli",
        ["vault=My Vault", "tabs", "ids"],
      ]);
    });

    it("falls back to the macOS app binary when the default binary is missing", async () => {
      const execFileMock = installExecFile((binary, callback) =>
        binary === MACOS_BINARY
          ? callback(null, "Recovered via fallback binary", "")
          : callback(execError("ENOENT"), "", "")
      );

      const result = await runObsidianCliArgs("version", ["version"]);

      expect(result.ok).toBe(true);
      expect(result.binary).toBe(MACOS_BINARY);
      expect(result.attemptedBinaries).toEqual(["obsidian", MACOS_BINARY]);
      expect(execFileMock).toHaveBeenCalledTimes(2);
    });

    it("reports every attempted binary when none can be found", async () => {
      installExecFile((_binary, callback) =>
        callback(execError("ENOENT", "spawn ENOENT"), "", "command not found")
      );

      const result = await runObsidianCliArgs("version", ["version"]);

      expect(result.ok).toBe(false);
      expect(result.errorCode).toBe("ENOENT");
      expect(result.exitCode).toBeNull();
      expect(result.stderr).toBe("command not found");
      expect(result.attemptedBinaries).toEqual([
        "obsidian",
        MACOS_BINARY,
        MACOS_CAPITALIZED_BINARY,
      ]);
    });

    it("returns a non-ENOENT failure without trying the remaining binaries", async () => {
      const execFileMock = installExecFile((_binary, callback) =>
        callback(execError(2), "", "unknown command")
      );

      const result = await runObsidianCliArgs("nope:read", ["nope:read"]);

      expect(result).toMatchObject({ ok: false, exitCode: 2, stderr: "unknown command" });
      expect(result.attemptedBinaries).toEqual(["obsidian"]);
      expect(execFileMock).toHaveBeenCalledTimes(1);
    });

    it("gives a call 45 s by default, so a search on a large vault finishes and the kill still comes before Codex's 60 s MCP tool limit (https://github.com/Brevilabs/obsidian-copilot-private/issues/1032)", async () => {
      const execFileMock = installExecFile((_binary, callback) => callback(null, "[]", ""));

      await runObsidianCliArgs("search", ["search", "query=6747", "format=json"]);

      expect(execFileMock.mock.calls[0][2]).toMatchObject({ timeout: 45_000 });
    });

    it("reports a call killed by its timeout as timed out, keeping the output so far (https://github.com/logancyang/obsidian-copilot/issues/4905)", async () => {
      installExecFile((_binary, callback) => {
        callback(
          Object.assign(execError("", "Command failed"), { code: null, signal: "SIGTERM" }),
          "partial",
          ""
        );
        return { killed: true };
      });

      await expect(runObsidianCliArgs("search", ["search", "query=6747"])).resolves.toMatchObject({
        ok: false,
        timedOut: true,
        stdout: "partial",
        exitCode: null,
        signal: "SIGTERM",
      });
    });

    it("does not report a timeout when something other than Copilot stops the CLI (https://github.com/logancyang/obsidian-copilot/issues/4905)", async () => {
      installExecFile((_binary, callback) =>
        callback(
          Object.assign(execError("", "Command failed"), { code: null, signal: "SIGTERM" }),
          "",
          ""
        )
      );

      await expect(runObsidianCliArgs("search", ["search", "query=6747"])).resolves.toMatchObject({
        ok: false,
        timedOut: false,
        signal: "SIGTERM",
      });
    });

    it("does not report a timeout when the CLI is killed for printing more than the output limit (https://github.com/logancyang/obsidian-copilot/issues/4905)", async () => {
      installExecFile((_binary, callback) => {
        callback(execError("ERR_CHILD_PROCESS_STDIO_MAXBUFFER"), "x", "");
        return { killed: true };
      });

      await expect(runObsidianCliArgs("files", ["files"])).resolves.toMatchObject({
        ok: false,
        timedOut: false,
        errorCode: "ERR_CHILD_PROCESS_STDIO_MAXBUFFER",
      });
    });

    it("reports a call killed by its timeout as timed out even when the CLI exits 0 after the kill, as it does on macOS (https://github.com/Brevilabs/obsidian-copilot-private/issues/1032)", async () => {
      installExecFile((_binary, callback) => {
        callback(null, "", "");
        return { killed: true };
      });

      await expect(runObsidianCliArgs("eval", ["eval", "code=wait()"])).resolves.toMatchObject({
        ok: false,
        timedOut: true,
        exitCode: null,
        errorCode: null,
        signal: "SIGTERM",
      });
    });

    it("rejects on a non-desktop runtime", async () => {
      (Platform as unknown as { isDesktopApp: boolean }).isDesktopApp = false;

      await expect(runObsidianCliArgs("tabs", ["tabs"])).rejects.toThrow(
        "only supported in desktop Obsidian"
      );
    });
  });
});
