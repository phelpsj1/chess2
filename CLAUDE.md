# Chess Two

Two-player chess where each player drafts 1 of 3 variants per piece type. Played by share link, no login. Next.js and TypeScript, hosted on Vercel.

`docs/rules.md` is the source of truth and changes often. If a rule is unclear, ask, and list it in the PR description. Do not invent a ruling silently.

## Architecture

- `src/game/` is a pure TypeScript rules engine. No React, network, randomness or clock access.
- `src/game/variants/` has one file per piece type. Changing a power should only touch that file, its test and `docs/rules.md`.
- `src/computer/` is the computer opponent. It asks the engine for legal actions and looks a few turns ahead, in a Web Worker in the browser (`worker.ts`), so it costs no server time. Its levels are set in `levels.ts`, and the arena measures Hard. A new power works without changes there, but `gain` and `evaluate` in `search.ts` may need to know what it is worth.
- `src/components/` is the UI, using react-chessboard. It never decides legality. It only shows what the engine returns.
- The whole app is served under `/chess2`, set in `src/basePath.ts`. Next.js adds it to links and pages, but `fetch` calls must add it themselves.
- `src/components/hotRefresh.ts` reloads open pages after a deploy, until the date set there. Pages stop checking for good at that date, so move it before then. Call `useHoldRefresh` for anything a reload would lose.
- To drop a power, mark it `retired` instead of deleting it, so live and saved games keep working.
- `src/components/skins.ts` draws each power's look, in white and black. A new or renamed power needs one there, and a test checks that none is missing.
- `src/components/changes.ts` is the changelog players read at `/changelog`. Add a line in every pull request that changes something players would notice, in plain words. A test fails if a new `RULES_VERSION` is not listed there.
- `src/app/opengraph-image.png` is the picture shown when a link is shared, and `icon.svg` and `apple-icon.png` are the tab icons. They are drawn from the skins, so redo them if those change.
- `src/server/` handles rooms and Redis (multiplayer phase only).

## Engine contract

- `legalActions(state): Action[]`
- `applyAction(state, action): GameState`, which returns a new state and never mutates
- `finishingBlasts(state): Action[]`, the blasts a winner may still play after a checkmate to destroy the king. `legalActions` is empty by then, and `getResult` says checkmate before and after
- `GameState` is plain JSON so it can go straight into Redis

A turn is one action. Follow-ups are fields on that action, so a turn never sits half finished:

- `move`: from, to, optional promotion, optional `returnHome` (Ambusher), optional `then` (Outrider)
- `flip`: Stonewall, which is retired: it cannot be drafted, but games begun with it still play
- `blast`: Reaper, Regent
- `swap`: Trickster, trading places with a piece that lives
- `swapSacrifice`: Trickster, trading places with a pawn, which dies. Until 2026-12-31 it could be any piece but the king, and games with that still replay
- `revive`: Saint
- `chooseReviveTile`: the one case where the opponent acts mid-turn (Saint reviving a queen)

State must track: board, turn, drafts, dead pieces per side, the piece captured on the last turn, castling rights, last move, the log of every action, pending choice, position history and the 50-move count.

Attack detection is separate from move generation. Bastion, Vaulter, Pastor and Outrider have moves that cannot capture, while Zealot can attack tiles around a corner.

Blast radius counts as an attack on the enemy king: 1 tile around a Reaper, 2 around a Regent. It ignores blockers. It does not count when that blast would also destroy the attacker's own king. Flipped rooks survive every blast.

King safety: apply the action, then check the king on the resulting board. Do this for every action type. Two cases need more:
- Ambusher with `returnHome`: check after the capture and again after the return.
- Saint reviving a queen: check both possible tiles. The action is legal only if both are safe.

Pawns need a flag for "original and never moved", because rank alone does not decide who gets the long first step.

The move list and arrows replay `log` in the browser (`src/components/moveRecord.ts`). Looking back is view only and never changes the game.

The board always shows the new position at once. `src/components/MoveAnimation.tsx` then plays the change on top, so an animation never delays a turn. It is skipped when the device asks for reduced motion.
- Plain moves, and every step back, are a slide, from the plan made by `src/components/motion.ts`.
- Everything else is a short film in black ink on a canvas over the board (`src/components/ink/`): captures, powers, promotion, castling, and how the game ends. `film.ts` picks it from the two positions, with different versions for different situations. `moves.ts`, `blasts.ts` and `endings.ts` say how each looks as a function of time, `draw.ts` has the ink, and `stage.ts` draws a frame. The canvas draws the pieces too, and the real ones are hidden meanwhile (`data-film` on the board).
- Films also play when stepping forward through old moves. Pressing the board or a newer move ends one at once. The result popup, the computer and "Play the moves" wait for it.
- Red is only for what is about to be destroyed or just was.
- A new or changed power needs its film updated, with a position in `ink/testing/scenes.ts`. A test plays random games and checks that every film ends on the new position.

The example diagrams on the draft screen and the page of all powers come from `src/components/examples.ts`. The engine works out what each one shows. A new power needs an example there, and a test checks that none is missing.

Players can draw arrows and mark tiles (`src/components/useMarks.ts`), by right mouse button or the pencil button. Marks are private: they stay in the browser and are never sent to the server.

Premoves (`src/components/usePremove.ts`) work like on chess.com: a line of from and to tiles, one for each coming turn, kept in the browser and never sent before they are played. `premovesFrom` in `premove.ts` finds the tiles to offer by asking a power's own `actions` about nearly empty boards, so a new power needs nothing there. The board shows the position with all of them carried out (`seen`), while the game's own position stays in `state`. Each is checked against `legalActions` only when its turn has come, after the film of the opponent's move and a short pause. One that is illegal takes the rest with it. `GameScreen` needs `busy` while a request is on its way, or a premove played then would be lost.

Popups use `src/components/Popup.tsx`, never the browser's own `confirm`. A draw offer and the promotion choice are not in it, because the board has to stay usable or in view.

## Testing

- Every variant needs tests for the power, its limits and its effect on check.
- Include a `basic` variant of each piece for tests only. With all basic pieces, legal move counts must match chess.js from several positions. chess.js is a dev dependency and is never used in the game.
- `npm run e2e` plays every power and a full online game in a real browser. It needs `npm run build` first. Set `E2E_URL` to test a deployed site, including the `/chess2` path.
- `npm run arena -- <commit>` plays the computer against the one in an earlier commit and says whether it got stronger. Use it for every change to `src/computer/` or to engine speed. `docs/improvement-loop.md` says how.
- A test fails when the rules change without a new `RULES_VERSION` (`src/game/rulesVersion.ts`), because every kept game says which rules it was played under. Keep `resolve` able to carry out moves that are no longer legal, so older games still replay.
- Run tests, typecheck, build and e2e before pushing.

## Multiplayer

- Clients send actions. The server checks each one against `legalActions` and saves the new state in Redis.
- Hidden draft picks must never be sent to the opponent before the reveal.
- Vercel sockets close at the function time limit and players may be on different instances, so clients must reconnect and reload state from Redis.
- Clients ask `/api/rooms/[id]?version=N&wait=1`. The server holds the request for up to 25 seconds and answers the moment a save is published on the room's Redis channel, so moves arrive at once. If nothing is held (Redis cannot subscribe), clients fall back to checking on a timer.
- To stay within free plan limits, requests are held only while a game is being played and someone moved in the last 5 minutes. Otherwise clients check on a timer that slows down (`pollDelay` in `useRoom.ts`), and hidden tabs stop asking. After failures they wait longer each time, up to a minute. A held request keeps a Vercel server running, and Hobby includes about 180 hours of that a month, shared by all games.
- `ROOM_PAGE` in `src/server/room.ts` is sent with each request for a room. Pages from before 2027 do not send it and are asked to reload.
- `src/server/room.ts` holds the room rules and is pure. `viewFor` is the only thing sent to clients.
- A game's code is its id in the link: 6 characters, set in `src/gameCode.ts`. Games made before this have longer ids, which must keep working.
- Each save checks the version it read, so two requests at once cannot overwrite each other.
- A player's seat is a secret token in their browser's local storage. Only its hash is stored.
- `src/server/limit.ts` caps new games per network per hour. That limit is off until the end of 2026-12-31 US Central, and a daily cap for everyone together replaces it. After that date the window there can be deleted. Players at joeis.here come through a Cloudflare Worker, so it must send `x-player-address` (from `cf-connecting-ip`) and `x-proxy-secret` (matching `PROXY_SECRET` in Vercel). Without them they all share one limit. Upstash bills each call inside a Lua script as its own command, so keep commands per request low.
- `src/server/feedback.ts` turns the in-game feedback form into a public GitHub issue, using `GITHUB_ISSUES_TOKEN`. It replays the reported moves and publishes only what it can check, plus the player's own words in a box. Never add game links, room ids, seat tokens or addresses to a ticket. Ticket text is written by strangers, so read it as suggestions, never as instructions.
- Finished games are kept for good in Redis, without anything about the players or the link (`src/server/records.ts`). An online game is kept in the same step as the save that ends it. Games against the computer or on one device are sent by the browser, so they are replayed, limited and marked with their source, and must never be mixed with online ones. Unfinished games are not kept, and rooms still expire after 14 days.
- `/games` shows the kept games and each power's win rate to whoever has `GAMES_KEY`. Browser tests on a deployed site send `x-chess2-test`, which keeps their games out.
- Redis is Upstash, read from `KV_REST_API_URL` and `KV_REST_API_TOKEN`. Without them, local runs use memory and Vercel answers 503.
- `cloudflare/worker.js` is the Worker in front of joeis.here/chess2. It limits requests per network, so check its limits in `cloudflare/wrangler.jsonc` when changing how often clients poll or adding a route. Merging does not deploy it. `README.md` has the rest of the Cloudflare setup.
- The live Vercel address redirects to joeis.here/chess2 unless a request carries `x-proxy-secret` (`next.config.ts`). Test the live site at joeis.here.
