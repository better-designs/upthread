import type { Thread } from "./score";

const USER_AGENT = "upthread/0.1 (+https://github.com/better-designs/upthread)";

/** Reddit's listing shape, limited to the fields Upthread reads. */
interface RedditListing {
  data: {
    children: Array<{
      data: {
        id: string;
        subreddit: string;
        title: string;
        selftext?: string;
        permalink: string;
        author: string;
        created_utc: number;
        num_comments: number;
        score: number;
        locked?: boolean;
        archived?: boolean;
      };
    }>;
  };
}

/** Fetches an app-only token. Reddit refuses search requests that carry no token. */
async function appToken(): Promise<string> {
  const id = process.env.REDDIT_CLIENT_ID;
  const secret = process.env.REDDIT_CLIENT_SECRET;
  if (!id || !secret) {
    throw new Error(
      "Set REDDIT_CLIENT_ID and REDDIT_CLIENT_SECRET. Create a free app at https://www.reddit.com/prefs/apps (type: script). See the README.",
    );
  }
  const res = await fetch("https://www.reddit.com/api/v1/access_token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${btoa(`${id}:${secret}`)}`,
      "Content-Type": "application/x-www-form-urlencoded",
      "User-Agent": USER_AGENT,
    },
    body: "grant_type=client_credentials",
  });
  if (!res.ok) throw new Error(`Reddit refused the app credentials (HTTP ${res.status}).`);
  const body = (await res.json()) as { access_token?: string };
  if (!body.access_token) throw new Error("Reddit returned no access token.");
  return body.access_token;
}

function toThread(d: RedditListing["data"]["children"][number]["data"]): Thread {
  return {
    id: d.id,
    subreddit: d.subreddit,
    title: d.title,
    body: d.selftext ?? "",
    url: `https://www.reddit.com${d.permalink}`,
    author: d.author,
    createdUtc: d.created_utc,
    comments: d.num_comments,
    upvotes: d.score,
    closed: Boolean(d.locked || d.archived),
  };
}

async function get(path: string, token: string): Promise<Response> {
  return fetch(`https://oauth.reddit.com${path}`, {
    headers: { Authorization: `Bearer ${token}`, "User-Agent": USER_AGENT },
  });
}

/** Reads one post by its id, such as "1h2k3j". */
export async function fetchThread(id: string): Promise<Thread> {
  const res = await get(`/by_id/t3_${encodeURIComponent(id)}?raw_json=1`, await appToken());
  if (!res.ok) throw new Error(`Reddit returned HTTP ${res.status} for post ${id}.`);
  const child = ((await res.json()) as RedditListing).data.children[0];
  if (!child) throw new Error(`No Reddit post with id ${id}.`);
  return toThread(child.data);
}

/** A search window Reddit understands. */
export type Window = "day" | "week" | "month";

/** Searches each subreddit for each query, newest first. Reads only; never posts. */
export async function searchThreads(
  subreddits: string[],
  queries: string[],
  window: Window,
): Promise<Thread[]> {
  const token = await appToken();
  const threads: Thread[] = [];
  for (const sub of subreddits) {
    for (const query of queries) {
      const params = new URLSearchParams({
        q: query,
        restrict_sr: "1",
        sort: "new",
        t: window,
        limit: "25",
        raw_json: "1",
      });
      const res = await get(`/r/${encodeURIComponent(sub)}/search?${params}`, token);
      if (res.status === 429) throw new Error("Reddit rate limit reached. Wait a minute and run again.");
      if (!res.ok) {
        console.warn(`Skipped r/${sub} "${query}": HTTP ${res.status}`);
        continue;
      }
      const listing = (await res.json()) as RedditListing;
      for (const child of listing.data.children) threads.push(toThread(child.data));
      // Stay well under Reddit's limit of 100 requests a minute for one app.
      await Bun.sleep(700);
    }
  }
  return threads;
}
