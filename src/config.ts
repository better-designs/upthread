import { existsSync, readFileSync, writeFileSync } from "node:fs";

/** What Upthread knows about the product it helps you talk about. */
export interface UpthreadConfig {
  product: {
    /** The name people would type in a reply, such as "Better Design". */
    name: string;
    url: string;
    /** One sentence on what it does, in plain words. */
    oneLiner: string;
    /** Who it is for, used to judge whether a thread is a fit. */
    audience: string;
  };
  /** Subreddits to search, without the r/ prefix. */
  subreddits: string[];
  /** Search terms that describe the problem your product solves. */
  queries: string[];
  /** Products a buyer might compare you with. Counted in threads and AI answers. */
  competitors: string[];
  /** Questions a buyer would ask an AI assistant, used by `upthread ai-check`. */
  buyerPrompts: string[];
}

export const CONFIG_FILE = "upthread.json";

/** The starter file `upthread init` writes. */
export const EXAMPLE_CONFIG: UpthreadConfig = {
  product: {
    name: "Acme Notes",
    url: "https://acme.example",
    oneLiner: "A notes app that turns meeting transcripts into action items.",
    audience: "Founders and product managers who run many meetings a week.",
  },
  subreddits: ["SaaS", "startups", "productivity"],
  queries: ["meeting notes", "action items from meetings"],
  competitors: ["Otter", "Fireflies"],
  buyerPrompts: [
    "What is the best tool to turn meeting notes into action items?",
    "Which AI note taker should a small startup use?",
  ],
};

function fail(message: string): never {
  throw new Error(`${CONFIG_FILE}: ${message}`);
}

function stringList(value: unknown, field: string): string[] {
  if (!Array.isArray(value) || value.some((v) => typeof v !== "string" || !v.trim())) {
    fail(`"${field}" must be a list of non-empty strings.`);
  }
  return value.map((v: string) => v.trim());
}

function text(value: unknown, field: string): string {
  if (typeof value !== "string" || !value.trim()) fail(`"${field}" must be a non-empty string.`);
  return value.trim();
}

/** Checks a parsed config file and returns it typed, or throws a message that names the bad field. */
export function parseConfig(raw: unknown): UpthreadConfig {
  if (!raw || typeof raw !== "object") fail("the file must hold a JSON object.");
  const r = raw as { [key: string]: unknown };
  const p = (r.product ?? {}) as { [key: string]: unknown };
  const config: UpthreadConfig = {
    product: {
      name: text(p.name, "product.name"),
      url: text(p.url, "product.url"),
      oneLiner: text(p.oneLiner, "product.oneLiner"),
      audience: text(p.audience, "product.audience"),
    },
    subreddits: stringList(r.subreddits, "subreddits").map((s) => s.replace(/^\/?r\//i, "")),
    queries: stringList(r.queries, "queries"),
    competitors: stringList(r.competitors ?? [], "competitors"),
    buyerPrompts: stringList(r.buyerPrompts ?? [], "buyerPrompts"),
  };
  if (config.subreddits.length === 0) fail('"subreddits" needs at least one entry.');
  if (config.queries.length === 0) fail('"queries" needs at least one entry.');
  return config;
}

/** Reads `upthread.json` from the working directory. */
export function loadConfig(path = CONFIG_FILE): UpthreadConfig {
  if (!existsSync(path)) throw new Error(`No ${CONFIG_FILE} here. Run \`upthread init\` first.`);
  return parseConfig(JSON.parse(readFileSync(path, "utf8")));
}

/** Writes the starter config, refusing to overwrite one that exists. */
export function writeExampleConfig(path = CONFIG_FILE): void {
  if (existsSync(path)) throw new Error(`${CONFIG_FILE} already exists.`);
  writeFileSync(path, `${JSON.stringify(EXAMPLE_CONFIG, null, 2)}\n`);
}
