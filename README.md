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
