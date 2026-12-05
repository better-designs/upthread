import type { UpthreadConfig } from "./config";
import type { Thread } from "./score";

/** The rules every draft follows. They are why Upthread exists. */
export const DRAFT_SYSTEM = `You help a founder reply to a Reddit thread from their own account.
Rules:
- Answer the person's actual question first, in the first two sentences, as a helpful peer would.
- If other tools fit better, say so. Name two or three real options with an honest trade-off for each.
- Mention the founder's product at most once, and say plainly that the founder built it.
- Never pretend to be a customer, never invent usage numbers, reviews or experiences.
- Match the subreddit's tone. Plain words, no marketing language, no emoji, no hashtags.
- Under 120 words. Output only the reply text.`;

/** Builds the prompt for one thread. */
export function draftPrompt(thread: Thread, config: UpthreadConfig, withLink: boolean): string {
  const { product } = config;
  return [
    `Founder's product: ${product.name}: ${product.oneLiner}`,
    `Built for: ${product.audience}`,
    withLink ? `The founder may include this link once: ${product.url}` : "Do not include any link.",
    config.competitors.length ? `Known alternatives: ${config.competitors.join(", ")}` : "",
    "",
    `Thread in r/${thread.subreddit}, by u/${thread.author}:`,
    `Title: ${thread.title}`,
    thread.body ? `Body:\n${thread.body.slice(0, 4000)}` : "Body: (none)",
  ]
    .filter((line) => line !== "")
    .join("\n");
}

/**
 * Makes sure the reply says the founder built the product.
 * The model is told to disclose, but a missed disclosure is the one failure
 * that turns a helpful reply into a fake recommendation, so code enforces it.
 */
export function ensureDisclosure(reply: string, productName: string): string {
  const name = productName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const namesProduct = new RegExp(`\\b${name}\\b`, "i").test(reply);
  if (!namesProduct) return reply;
  const discloses = new RegExp(
    `\\b(I|we)\\b[^.\\n]{0,40}\\b(built|build|building|made|make|run|founded|work on|created)\\b[^.\\n]{0,40}\\b${name}\\b|\\b${name}\\b[^.\\n]{0,40}\\b(I|we)\\b[^.\\n]{0,20}\\b(built|build|made|run|founded|created)\\b|disclosure`,
    "i",
  ).test(reply);
  return discloses ? reply : `${reply}\n\n(Disclosure: I built ${productName}.)`;
}

/** Removes links the model added when the founder asked for none. */
export function stripLinks(reply: string): string {
  return reply.replace(/\bhttps?:\/\/\S+/gi, "").replace(/[ \t]{2,}/g, " ").trim();
}
