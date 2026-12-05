/** A Reddit post, reduced to the fields Upthread reads. */
export interface Thread {
  id: string;
  subreddit: string;
  title: string;
  body: string;
  url: string;
  author: string;
  createdUtc: number;
  comments: number;
  upvotes: number;
  /** Locked or archived threads take no new replies. */
  closed: boolean;
}

/** A thread with the reasons it ranks where it does. */
export interface ScoredThread extends Thread {
  score: number;
  reasons: string[];
  /** True when the thread already names the product, so a reply may not be needed. */
  mentionsProduct: boolean;
}

/** Phrases a person uses when they are about to choose a tool. Weight is how strongly each one signals that. */
const INTENT: Array<[RegExp, number, string]> = [
  [/\balternatives? (to|for)\b/i, 4, "asks for an alternative"],
  [/\b(looking for|searching for|in search of)\b/i, 3, "is looking for something"],
  [/\b(recommend|recommendations?|suggest|suggestions?)\b/i, 3, "asks for a recommendation"],
  [/\b(what|which|any|best) (tool|app|software|service|platform)s?\b/i, 3, "asks which tool"],
  [/\b(anyone|anybody) (use|using|tried)\b/i, 2, "asks who uses what"],
  [/\b(vs\.?|versus|compared? to)\b/i, 2, "compares options"],
  [/\b(switch(ing)? from|moving away from|replace|replacing)\b/i, 2, "wants to switch"],
];

const HOUR = 60 * 60;

function mentions(text: string, name: string): boolean {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`\\b${escaped}\\b`, "i").test(text);
}

/**
 * Ranks how likely a thread is a buyer choosing a tool right now.
 * Closed threads score zero, because nobody can reply to them.
 */
export function scoreThread(
  thread: Thread,
  opts: { product: string; competitors: string[]; now?: number },
): ScoredThread {
  const text = `${thread.title}\n${thread.body}`;
  const reasons: string[] = [];
  let score = 0;

  for (const [pattern, weight, reason] of INTENT) {
    if (pattern.test(text)) {
      score += weight;
      reasons.push(reason);
    }
  }
  const named = opts.competitors.filter((c) => mentions(text, c));
  if (named.length > 0) {
    score += 3;
    reasons.push(`names ${named.join(", ")}`);
  }
  if (thread.title.trim().endsWith("?")) {
    score += 1;
    reasons.push("title is a question");
  }

  const ageHours = ((opts.now ?? Date.now() / 1000) - thread.createdUtc) / HOUR;
  if (ageHours < 24) {
    score += 2;
    reasons.push("under a day old");
  } else if (ageHours < 72) {
    score += 1;
    reasons.push("under three days old");
  }
  if (thread.comments < 30) {
    score += 1;
    reasons.push("few replies yet");
  }

  if (thread.closed) {
    return { ...thread, score: 0, reasons: ["closed to replies"], mentionsProduct: false };
  }
  return { ...thread, score, reasons, mentionsProduct: mentions(text, opts.product) };
}

/** Removes duplicates found by several queries and sorts the best threads first. */
export function rankThreads(threads: ScoredThread[], minScore: number): ScoredThread[] {
  const byId = new Map<string, ScoredThread>();
  for (const t of threads) byId.set(t.id, t);
  return [...byId.values()]
    .filter((t) => t.score >= minScore)
    .sort((a, b) => b.score - a.score || b.createdUtc - a.createdUtc);
}
