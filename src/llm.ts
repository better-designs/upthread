import Anthropic from "@anthropic-ai/sdk";

/** Which Claude route answered, shown so the user knows what they paid with. */
export type Backend = "anthropic-api" | "claude-code";

/** Picks the API when a key is set, otherwise the local Claude Code login. */
export function pickBackend(): Backend {
  if (process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN) return "anthropic-api";
  if (Bun.which("claude")) return "claude-code";
  throw new Error("Set ANTHROPIC_API_KEY, or install Claude Code and sign in, so Upthread can write drafts.");
}

const MODEL = "claude-opus-5-5";

/** Sends one prompt to Claude and returns the text of the answer. */
export async function ask(system: string, prompt: string, backend = pickBackend()): Promise<string> {
  if (backend === "anthropic-api") {
    const client = new Anthropic();
    const response = await client.messages.create({
      model: MODEL,
      max_tokens: 16000,
      output_config: { effort: "medium" },
      system,
      messages: [{ role: "user", content: prompt }],
    });
    if (response.stop_reason === "refusal") throw new Error("Claude declined this request.");
    return response.content
      .flatMap((block) => (block.type === "text" ? [block.text] : []))
      .join("")
      .trim();
  }

  // Claude Code in print mode, with no tools, no MCP servers and no project settings,
  // so the answer depends on the prompt alone.
  const proc = Bun.spawn(
    [
      "claude",
      "-p",
      "--system-prompt",
      system,
      "--tools",
      "",
      "--strict-mcp-config",
      "--setting-sources",
      "",
      "--no-session-persistence",
      "--output-format",
      "text",
    ],
    { stdin: new Blob([prompt]), stdout: "pipe", stderr: "pipe" },
  );
  const [out, err, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  if (code !== 0) throw new Error(`claude exited with ${code}: ${err.trim() || out.trim()}`);
  return out.trim();
}
