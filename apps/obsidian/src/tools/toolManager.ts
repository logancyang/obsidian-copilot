import { logWarn } from "@/logger";

export class ToolManager {
  static async callTool(tool: unknown, args: unknown): Promise<unknown> {
    if (!tool) {
      throw new Error("Tool is undefined");
    }

    const typedTool = tool as { call: (args: unknown) => Promise<unknown>; name: string };
    const result = await typedTool.call(args);

    if (result === undefined || result === null) {
      logWarn(`[ToolCall] Tool "${typedTool.name}" returned null/undefined`);
      return null;
    }

    return result;
  }
}
