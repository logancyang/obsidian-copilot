export function extractTextFromChunk(content: unknown): string {
  if (typeof content === "string") {
    return content;
  }
  if (Array.isArray(content)) {
    return (content as Array<{ type?: string; text?: string }>)
      .filter((item) => item.type === "text")
      .map((item) => item.text ?? "")
      .join("");
  }
  return "";
}

export function removeThinkTags(text: unknown): string {
  const plainText = extractTextFromChunk(text);
  let cleanedText = plainText.replace(/<think>[\s\S]*?<\/think>/g, "");
  cleanedText = cleanedText.replace(/<think>[\s\S]*$/g, "");
  return cleanedText.trim();
}

export function cleanMessageForCopy(message: string): string {
  let cleanedMessage = message;

  cleanedMessage = removeThinkTags(cleanedMessage);

  cleanedMessage = cleanedMessage.replace(
    /```xml\s*[\s\S]*?<write(?:File|ToFile)>[\s\S]*?<\/write(?:File|ToFile)>[\s\S]*?```/g,
    ""
  );

  cleanedMessage = cleanedMessage.replace(
    /<write(?:File|ToFile)>[\s\S]*?<\/write(?:File|ToFile)>/g,
    ""
  );

  cleanedMessage = cleanedMessage.replace(
    /<!--TOOL_CALL_START:[^:]+:[^:]+:[^:]+:[^:]+:[^:]*:[^:]+-->[\s\S]*?<!--TOOL_CALL_END:[^:]+:[\s\S]*?-->/g,
    ""
  );

  cleanedMessage = cleanedMessage.replace(/<!--AGENT_REASONING:\w+:\d+:.*-->/g, "");

  cleanedMessage = cleanedMessage.replace(/\n{3,}/g, "\n\n");

  cleanedMessage = cleanedMessage.trim();

  return cleanedMessage;
}
