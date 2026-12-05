/** One buyer prompt and which names the answer contained. */
export interface MentionResult {
  prompt: string;
  mentionsProduct: boolean;
  competitorsNamed: string[];
}

function named(text: string, name: string): boolean {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`\\b${escaped}\\b`, "i").test(text);
}

/** Reads one AI answer and records whether it named the product and which competitors it named. */
export function countMentions(
  prompt: string,
  answer: string,
  product: string,
  competitors: string[],
): MentionResult {
  return {
    prompt,
    mentionsProduct: named(answer, product),
    competitorsNamed: competitors.filter((c) => named(answer, c)),
  };
}

/** The system prompt for the check: a neutral assistant, so the answer is what a buyer would see. */
export const AI_CHECK_SYSTEM =
  "You are a helpful assistant. Answer the user's question directly, naming specific products where it helps.";
