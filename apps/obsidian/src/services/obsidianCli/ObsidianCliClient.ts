import { Platform } from "obsidian";

const DEFAULT_OBSIDIAN_CLI_BINARY = "obsidian";

const OBSIDIAN_CLI_MACOS_FALLBACK_BINARIES = [
  "/Applications/Obsidian.app/Contents/MacOS/obsidian",
  "/Applications/Obsidian.app/Contents/MacOS/Obsidian",
];

// A search on a large vault can need more than 15 s; 45 s still kills the call before Codex's 60 s default MCP tool limit, so the agent gets this error rather than Codex's.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1032
const DEFAULT_OBSIDIAN_CLI_TIMEOUT_MS = 45_000;

const DEFAULT_OBSIDIAN_CLI_MAX_BUFFER_BYTES = 1_048_576;

export type ObsidianCliParamValue = string | number | boolean | null | undefined;

export interface ObsidianCliInvocation {
  command: string;
  vault?: string;
  params?: Record<string, ObsidianCliParamValue>;
  timeoutMs?: number;
  maxBufferBytes?: number;
  binary?: string;
}

export interface ObsidianCliProcessResult {
  command: string;
  args: string[];
  binary: string;
  attemptedBinaries: string[];
  ok: boolean;
  stdout: string;
  stderr: string;
  exitCode: number | null;
  errorCode: string | number | null;
  signal: string | null;
  durationMs: number;
}

type ExecFileCallback = (error: ExecFileError | null, stdout: string, stderr: string) => void;

interface ExecFileError extends Error {
  code?: string | number | null;
  signal?: string | null;
}

interface ExecFileOptions {
  timeout?: number;
  maxBuffer?: number;
  windowsHide?: boolean;
}

interface ExecFileChild {
  killed: boolean;
}

type ExecFileFn = (
  file: string,
  args: string[],
  options: ExecFileOptions,
  callback: ExecFileCallback
) => ExecFileChild;

interface ChildProcessModule {
  execFile?: ExecFileFn;
}

interface RequireContainer {
  require?: (id: string) => unknown;
}

interface ElectronModule {
  ipcRenderer: { sendSync: (channel: string, ...args: unknown[]) => unknown };
}

interface ProcessContainer {
  process?: {
    env?: Record<string, string | undefined>;
  };
}

export function isDesktopRuntime(): boolean {
  const platform = Platform as unknown as { isDesktopApp?: boolean; isDesktop?: boolean };
  return Boolean(platform.isDesktopApp ?? platform.isDesktop);
}

function getRuntimeRequire(): (id: string) => unknown {
  const container = window as unknown as RequireContainer;
  if (typeof container.require !== "function") {
    throw new Error(
      "Node require is unavailable in this runtime. Obsidian CLI commands require the desktop app."
    );
  }
  return container.require;
}

export function isObsidianCliEnabled(): boolean {
  const electron = getRuntimeRequire()("electron") as ElectronModule;
  // Obsidian keeps its per-device Command line interface toggle in the main process and has no
  // plugin API for it; a null "cli" message reads it, and releases before 1.12 do not answer.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/726
  return electron.ipcRenderer.sendSync("cli", null) === true;
}

function getExecFileFunction(): ExecFileFn {
  const runtimeRequire = getRuntimeRequire();
  const childProcessModule = runtimeRequire("child_process") as ChildProcessModule;
  if (typeof childProcessModule.execFile !== "function") {
    throw new Error("Failed to resolve child_process.execFile");
  }
  return childProcessModule.execFile;
}

function normalizeCliParameterValue(value: string): string {
  return value.replace(/\n/g, "\\n").replace(/\t/g, "\\t");
}

function getCliBinaryCandidatesFromEnv(): string[] {
  const container = window as unknown as ProcessContainer;
  const env = container.process?.env;
  if (!env) {
    return [];
  }

  const envCandidates = [env.OBSIDIAN_CLI_BINARY, env.OBSIDIAN_CLI_PATH];
  return envCandidates.map((candidate) => candidate?.trim() || "").filter(Boolean);
}

function resolveBinaryCandidates(explicitBinary?: string): string[] {
  const explicit = explicitBinary?.trim();
  if (explicit) {
    return [explicit];
  }

  const candidates = [
    ...getCliBinaryCandidatesFromEnv(),
    DEFAULT_OBSIDIAN_CLI_BINARY,
    ...OBSIDIAN_CLI_MACOS_FALLBACK_BINARIES,
  ];

  return Array.from(new Set(candidates.map((candidate) => candidate.trim()).filter(Boolean)));
}

export function buildObsidianCliArgs(invocation: ObsidianCliInvocation): string[] {
  const args: string[] = [];

  const trimmedVault = invocation.vault?.trim();
  if (trimmedVault) {
    args.push(`vault=${trimmedVault}`);
  }

  args.push(invocation.command);

  const entries = Object.entries(invocation.params || {});
  entries.sort(([left], [right]) => left.localeCompare(right));

  for (const [key, value] of entries) {
    if (value === undefined || value === null) {
      continue;
    }

    if (typeof value === "boolean") {
      if (value) {
        args.push(key);
      }
      continue;
    }

    args.push(`${key}=${normalizeCliParameterValue(String(value))}`);
  }

  return args;
}

function toExitCode(code: string | number | null | undefined): number | null {
  return typeof code === "number" ? code : null;
}

async function executeOnce(
  execFile: ExecFileFn,
  command: string,
  binary: string,
  args: string[],
  timeoutMs: number,
  maxBufferBytes: number,
  attemptedBinaries: string[]
): Promise<ObsidianCliProcessResult> {
  const startedAt = Date.now();
  let child!: ExecFileChild;
  const [error, stdout, stderr] = await new Promise<Parameters<ExecFileCallback>>((resolve) => {
    child = execFile(
      binary,
      args,
      { timeout: timeoutMs, maxBuffer: maxBufferBytes, windowsHide: true },
      (...outcome) => resolve(outcome)
    );
  });
  const outcome = {
    command,
    args,
    binary,
    attemptedBinaries: [...attemptedBinaries],
    stdout: stdout || "",
    stderr: stderr || "",
    durationMs: Date.now() - startedAt,
  };
  if (error) {
    return {
      ...outcome,
      ok: false,
      exitCode: toExitCode(error.code),
      errorCode: error.code ?? null,
      signal: error.signal ?? null,
    };
  }
  // On macOS the CLI exits 0 when the timeout's SIGTERM stops it, so execFile reports a killed call as a success.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1032
  if (child.killed) {
    return { ...outcome, ok: false, exitCode: null, errorCode: null, signal: "SIGTERM" };
  }
  return { ...outcome, ok: true, exitCode: 0, errorCode: null, signal: null };
}

export async function runObsidianCliCommand(
  invocation: ObsidianCliInvocation
): Promise<ObsidianCliProcessResult> {
  const command = invocation.command?.trim();
  if (!command) {
    throw new Error("Obsidian CLI command is required");
  }
  return await runObsidianCliArgs(
    command,
    buildObsidianCliArgs({ ...invocation, command }),
    invocation
  );
}

export async function runObsidianCliArgs(
  command: string,
  args: string[],
  options: Pick<ObsidianCliInvocation, "timeoutMs" | "maxBufferBytes" | "binary"> = {}
): Promise<ObsidianCliProcessResult> {
  if (!isDesktopRuntime()) {
    throw new Error("Obsidian CLI commands are only supported in desktop Obsidian.");
  }

  const timeoutMs = options.timeoutMs ?? DEFAULT_OBSIDIAN_CLI_TIMEOUT_MS;
  const maxBufferBytes = options.maxBufferBytes ?? DEFAULT_OBSIDIAN_CLI_MAX_BUFFER_BYTES;
  const execFile = getExecFileFunction();
  const candidateBinaries = resolveBinaryCandidates(options.binary);
  const attemptedBinaries: string[] = [];

  let lastResult: ObsidianCliProcessResult | null = null;
  for (const candidateBinary of candidateBinaries) {
    attemptedBinaries.push(candidateBinary);
    const result = await executeOnce(
      execFile,
      command,
      candidateBinary,
      args,
      timeoutMs,
      maxBufferBytes,
      attemptedBinaries
    );
    lastResult = result;

    if (result.ok) {
      return result;
    }

    if (result.errorCode !== "ENOENT") {
      return result;
    }
  }

  if (lastResult) {
    return lastResult;
  }

  throw new Error("Obsidian CLI execution failed before process spawn.");
}

export async function runRandomReadCommand(vault?: string): Promise<ObsidianCliProcessResult> {
  return await runObsidianCliCommand({
    command: "random:read",
    vault,
  });
}
