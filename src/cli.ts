#!/usr/bin/env bun
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { AI_CHECK_SYSTEM, countMentions } from "./ai-check";
import { CONFIG_FILE, loadConfig, writeExampleConfig } from "./config";
import { DRAFT_SYSTEM, draftPrompt, ensureDisclosure, stripLinks } from "./draft";
import { ask, pickBackend } from "./llm";
import { fetchThread, searchThreads, type Window } from "./reddit";
import { rankThreads, scoreThread, type ScoredThread, type Thread } from "./score";

const STATE_DIR = ".upthread";
const THREADS_FILE = `${STATE_DIR}/threads.json`;

const HELP = `upthread: find Reddit threads where buyers ask for a tool like yours, and answer them honestly.

Usage
  upthread init                     Write a starter ${CONFIG_FILE}
  upthread find [--window week] [--min 4] [--json]
                                    Rank recent threads where people choose a tool
  upthread draft <id|url> [--link]  Draft a disclosed reply for you to post yourself
  upthread ai-check                 Ask Claude your buyer prompts, count who gets named

Upthread reads Reddit and writes drafts. It never posts, votes or logs in as you.`;

function age(createdUtc: number): string {
  const hours = Math.max(0, (Date.now() / 1000 - createdUtc) / 3600);
  return hours < 24 ? `${Math.round(hours)}h` : `${Math.round(hours / 24)}d`;
}

async function find(args: string[]): Promise<void> {
  const { values } = parseArgs({
    args,
    options: {
      window: { type: "string", default: "week" },
      min: { type: "string", default: "4" },
      json: { type: "boolean", default: false },
    },
  });
  const window = values.window as Window;
  if (!["day", "week", "month"].includes(window)) throw new Error("--window must be day, week or month.");
  const config = loadConfig();
  const raw = await searchThreads(config.subreddits, config.queries, window);
  const ranked = rankThreads(
    raw.map((t) => scoreThread(t, { product: config.product.name, competitors: config.competitors })),
    Number(values.min),
  );

  mkdirSync(STATE_DIR, { recursive: true });
  writeFileSync(THREADS_FILE, `${JSON.stringify(ranked, null, 2)}\n`);

  if (values.json) {
    console.log(JSON.stringify(ranked, null, 2));
    return;
  }
  if (ranked.length === 0) {
    console.log(`No thread scored ${values.min} or more in the last ${window}. Try --window month or --min 2.`);
    return;
  }
  for (const t of ranked) {
    const flag = t.mentionsProduct ? `  (already names ${config.product.name})` : "";
    console.log(`${String(t.score).padStart(2)}  r/${t.subreddit}  ${age(t.createdUtc)}  ${t.comments} replies  [${t.id}]${flag}`);
    console.log(`    ${t.title}`);
    console.log(`    ${t.reasons.join("; ")}`);
    console.log(`    ${t.url}\n`);
  }
  console.log(`${ranked.length} threads from ${raw.length} results. Saved to ${THREADS_FILE}.`);
  console.log("Next: upthread draft <id>");
}

function threadId(ref: string): string {
  const fromUrl = ref.match(/\/comments\/([a-z0-9]+)/i);
  return (fromUrl?.[1] ?? ref).replace(/^t3_/, "");
}

async function draft(args: string[]): Promise<void> {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: { link: { type: "boolean", default: false } },
  });
  const ref = positionals[0];
  if (!ref) throw new Error("Give a thread id from `upthread find`, or a Reddit post URL.");
  const id = threadId(ref);
  const config = loadConfig();
  const saved: ScoredThread[] = existsSync(THREADS_FILE) ? JSON.parse(readFileSync(THREADS_FILE, "utf8")) : [];
  const thread: Thread = saved.find((t) => t.id === id) ?? (await fetchThread(id));
  if (thread.closed) throw new Error("This thread is locked or archived, so it takes no replies.");

  let reply = await ask(DRAFT_SYSTEM, draftPrompt(thread, config, values.link));
  if (!values.link) reply = stripLinks(reply);
  reply = ensureDisclosure(reply, config.product.name);

  console.log(`Draft for "${thread.title}"\n${thread.url}\n`);
  console.log(reply);
  console.log("\nRead it, change what is not true for you, then post it from your own account.");
}

async function aiCheck(): Promise<void> {
  const config = loadConfig();
  if (config.buyerPrompts.length === 0) throw new Error(`Add "buyerPrompts" to ${CONFIG_FILE} first.`);
  const backend = pickBackend();
  let named = 0;
  for (const prompt of config.buyerPrompts) {
    const answer = await ask(AI_CHECK_SYSTEM, prompt, backend);
    const result = countMentions(prompt, answer, config.product.name, config.competitors);
    if (result.mentionsProduct) named += 1;
    const others = result.competitorsNamed.length ? result.competitorsNamed.join(", ") : "none";
    console.log(`${result.mentionsProduct ? "yes" : "no "}  ${prompt}`);
    console.log(`     competitors named: ${others}`);
  }
  console.log(`\n${config.product.name} named in ${named} of ${config.buyerPrompts.length} answers (Claude, via ${backend}).`);
}

async function main(): Promise<void> {
  const [command, ...rest] = process.argv.slice(2);
  switch (command) {
    case "init":
      writeExampleConfig();
      console.log(`Wrote ${CONFIG_FILE}. Fill in your product, subreddits and queries.`);
      return;
    case "find":
      return find(rest);
    case "draft":
      return draft(rest);
    case "ai-check":
      return aiCheck();
    default:
      console.log(HELP);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
