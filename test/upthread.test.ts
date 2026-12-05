import { describe, expect, test } from "bun:test";
import { countMentions } from "../src/ai-check";
import { parseConfig, EXAMPLE_CONFIG } from "../src/config";
import { ensureDisclosure, stripLinks } from "../src/draft";
import { rankThreads, scoreThread, type Thread } from "../src/score";

const NOW = 1_800_000_000;

function thread(over: Partial<Thread> = {}): Thread {
  return {
    id: "abc",
    subreddit: "SaaS",
    title: "Any alternatives to Otter for meeting notes?",
    body: "Looking for something cheaper.",
    url: "https://www.reddit.com/r/SaaS/comments/abc/x/",
    author: "someone",
    createdUtc: NOW - 3600,
    comments: 4,
    upvotes: 3,
    closed: false,
    ...over,
  };
}

const opts = { product: "Acme Notes", competitors: ["Otter"], now: NOW };

describe("scoreThread", () => {
  test("a fresh buyer question scores high and says why", () => {
    const s = scoreThread(thread(), opts);
    expect(s.score).toBeGreaterThanOrEqual(10);
    expect(s.reasons).toContain("asks for an alternative");
    expect(s.reasons).toContain("names Otter");
  });

  test("a closed thread scores zero", () => {
    expect(scoreThread(thread({ closed: true }), opts).score).toBe(0);
  });

  test("a plain update post scores low", () => {
    const s = scoreThread(
      thread({ title: "Our launch went well", body: "Sharing numbers.", createdUtc: NOW - 10 * 86400, comments: 80 }),
      opts,
    );
    expect(s.score).toBe(0);
  });

  test("flags a thread that already names the product", () => {
    expect(scoreThread(thread({ body: "Is Acme Notes any good?" }), opts).mentionsProduct).toBe(true);
  });

  test("rankThreads drops duplicates and low scores", () => {
    const a = scoreThread(thread(), opts);
    const b = scoreThread(thread({ id: "low", title: "Hello", body: "", comments: 99, createdUtc: NOW - 9e5 }), opts);
    expect(rankThreads([a, a, b], 4).map((t) => t.id)).toEqual(["abc"]);
  });
});

describe("ensureDisclosure", () => {
  test("adds a disclosure when the reply names the product without one", () => {
    const out = ensureDisclosure("Try Acme Notes, it is great.", "Acme Notes");
    expect(out).toEndWith("(Disclosure: I built Acme Notes.)");
  });

  test("keeps a reply that already discloses", () => {
    const reply = "Otter is solid. I built Acme Notes, which focuses on action items.";
    expect(ensureDisclosure(reply, "Acme Notes")).toBe(reply);
  });

  test("leaves a reply that does not name the product", () => {
    expect(ensureDisclosure("Otter works well for this.", "Acme Notes")).toBe("Otter works well for this.");
  });

  test("a customer-style claim still gets the disclosure", () => {
    expect(ensureDisclosure("We switched to Acme Notes last month.", "Acme Notes")).toContain("Disclosure");
  });
});

test("stripLinks removes URLs", () => {
  expect(stripLinks("See https://acme.example now")).toBe("See now");
});

test("countMentions finds product and competitors by whole word", () => {
  const r = countMentions("q", "Use Otter or Acme Notes.", "Acme Notes", ["Otter", "Fireflies"]);
  expect(r).toEqual({ prompt: "q", mentionsProduct: true, competitorsNamed: ["Otter"] });
});

test("parseConfig accepts the starter config and names a bad field", () => {
  expect(parseConfig(EXAMPLE_CONFIG).subreddits).toEqual(["SaaS", "startups", "productivity"]);
  expect(() => parseConfig({ ...EXAMPLE_CONFIG, queries: [] })).toThrow('"queries"');
});
