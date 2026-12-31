# Chess Two

Chess where both players secretly pick a power for every piece type before the first move. Play by share link or on one device. The rules are in [docs/rules.md](docs/rules.md).

## Run it

```bash
npm install
npm run dev
```

Then open http://localhost:3000/chess2. The game is served under `/chess2`, which is set in `src/basePath.ts`.

Online games work locally without any setup. They are kept in memory until the server stops.

## Test it

```bash
npm test
npm run typecheck
npm run build && npm run e2e
```

The first browser test run may need `npx playwright install chromium`.

## Deploy it

Import the repo into Vercel with the default settings. For online games, add an Upstash Redis database from the project's Storage tab, connect it to the project, then redeploy.

The in-game feedback button files public GitHub issues labeled `player feedback`. It needs a fine-grained GitHub token, made by the repo's owner for this repo only, with read and write access to Issues and nothing else. Save it in Vercel as `GITHUB_ISSUES_TOKEN`, then redeploy. When the token expires, replace it the same way.

Finished games are kept in the database. To look at them and at each power's win rate, open `/chess2/games` with the key saved in Vercel as `GAMES_KEY`. Any long random text works as the key.

## Cloudflare

joeis.here/chess2 goes through Cloudflare, on its free plan, before it reaches Vercel. Two things there limit abuse:

- A rate limiting rule on the domain blocks a network for 10 seconds after 200 requests to `/chess2` in 10 seconds. It stops floods before they use up the Worker's 100,000 free requests a day. The free plan allows one such rule.
- The Worker in `cloudflare/worker.js` passes requests to Vercel. It limits checks for moves, moves and feedback per network, and refuses large requests. The limits are in `cloudflare/wrangler.jsonc`.

Merging does not deploy the Worker. After changing it, run `npx wrangler deploy` in `cloudflare/`. Its `PROXY_SECRET` is kept between deploys.

The live site sends anyone who opens the Vercel address directly to joeis.here/chess2, so nobody skips these limits. It tells them apart by `PROXY_SECRET`, which must be the same in the Worker and in Vercel, or every page redirects to itself. The check is set when Vercel builds. To change the secret, remove it from Vercel and redeploy, change it in the Worker, then add the new one to Vercel and redeploy.
