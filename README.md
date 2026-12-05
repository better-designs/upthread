# Upthread

Find the Reddit threads where people are choosing a tool like yours, and answer them honestly, from your own account.

Upthread ranks recent threads by how likely the person is about to pick a tool. It drafts a reply that answers their question first, names real alternatives, and says plainly that you built your product. You read the draft, fix what is not true for you, and post it yourself.

It also asks Claude the questions your buyers ask, and counts how often it names you and your competitors.

## What Upthread never does

- It never posts, comments, votes or signs in as you. It reads Reddit and writes text to your terminal.
- It never writes as a customer. Every draft that names your product says you built it. The model is told to, and the code adds the line if the model forgets.
- It never runs extra accounts. Recommending your own product from accounts that look like strangers breaks Reddit's rules and, in many countries, the law on fake reviews.

## Install

```bash
bun install -g github:better-designs/upthread
```

Upthread needs [Bun](https://bun.sh) 1.1 or later.

## Set up

1. **Create a Reddit app.** Go to <https://www.reddit.com/prefs/apps>, choose **create an app**, pick **script**, and use `http://localhost:8080` as the redirect URI. Reddit also asks you to [register for API access](https://support.reddithelp.com/hc/en-us/articles/16160319875092-Reddit-Data-API-Wiki).
2. **Export the two values** Reddit shows:

   ```bash
   export REDDIT_CLIENT_ID=...      # the string under "personal use script"
   export REDDIT_CLIENT_SECRET=...
   ```

3. **Give Upthread a way to reach Claude.** Set `ANTHROPIC_API_KEY`, or sign in to [Claude Code](https://claude.com/claude-code). Upthread uses the API key when it is set and the Claude Code login otherwise.
4. **Describe your product:**

   ```bash
   upthread init        # writes upthread.json
   ```

   Fill in your product, the subreddits your buyers read, the problems they search for, your competitors and the questions they would ask an AI assistant.

## Use

```bash
upthread find                    # threads from the last week, best first
upthread find --window month --min 2
upthread draft 1h2k3j            # an id from `find`, or a full Reddit post URL
upthread draft 1h2k3j --link     # allow one link to your site
upthread ai-check                # how often Claude names you
```

`find` explains each score, such as "asks for an alternative; names Otter; under a day old", and flags threads that already name your product. It saves the list to `.upthread/threads.json`.

## Before you post

- Read the subreddit's rules. Many ban self-promotion or links. Skip those threads, or answer without naming your product.
- Reply where you can genuinely help. If a competitor fits the person better, say so.
- Keep the disclosure. It is what makes the reply trustworthy.

## Develop

```bash
bun install
bun test
bun run typecheck
```

## License

MIT. Made by [Better Design](https://better-design.com).
