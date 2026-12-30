// Plays the computer opponent in this checkout against the one in an earlier commit.
//   npm run arena -- [commit] [--pairs 60] [--ms 40] [--seed 1]
// Each pair is one set of drafts and opening moves, played twice with colors swapped.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { build } from "vite";

const OPENING_TURNS = 4;
const LONGEST = 200;

const root = fileURLToPath(new URL("..", import.meta.url));

async function bundle(source, out) {
  await build({
    configFile: false,
    logLevel: "error",
    root: source,
    resolve: { alias: { "@": join(source, "src") } },
    build: {
      ssr: true,
      outDir: out,
      rollupOptions: {
        input: { search: "src/computer/search.ts", game: "src/game/index.ts", random: "src/game/testing/random.ts" },
        preserveEntrySignatures: "strict",
        output: { entryFileNames: "[name].mjs" },
      },
    },
  });
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      pairs: { type: "string", default: "60" },
      ms: { type: "string", default: "40" },
      seed: { type: "string", default: "1" },
    },
  });
  const against = positionals[0] ?? "origin/main";
  const [pairs, ms, seed] = [values.pairs, values.ms, values.seed].map(Number);

  const temp = mkdtempSync(join(tmpdir(), "arena-"));
  try {
    const old = join(temp, "old");
    mkdirSync(old);
    const files = execFileSync("git", ["archive", against, "src"], { cwd: root, maxBuffer: 1 << 28 });
    execFileSync("tar", ["-x", "-C", old], { input: files });
    await bundle(root, join(temp, "new-build"));
    await bundle(old, join(temp, "old-build"));

    let next = 0;
    const results = [];
    // One core is left free, so that every move gets its full thinking time.
    const workers = Math.max(1, availableParallelism() - 1);
    await Promise.all(Array.from({ length: workers }, () => new Promise((resolve, reject) => {
      const worker = new Worker(new URL(import.meta.url), { workerData: { temp, ms } });
      const give = () => {
        if (next < pairs) worker.postMessage(seed + next++);
        else worker.terminate().then(resolve);
      };
      worker.on("message", (pair) => {
        results.push(pair);
        give();
      });
      worker.on("error", reject);
      give();
    })));
    report(results, against);
  } finally {
    rmSync(temp, { recursive: true });
  }
}

function report(results, against) {
  const games = results.flatMap(({ games }) => games);
  const count = (score) => games.filter((game) => game.score === score).length;
  // Pairs are the independent unit, because both games share drafts and opening.
  const pairScores = results.map(({ games }) => (games[0].score + games[1].score) / 2);
  const mean = pairScores.reduce((a, b) => a + b, 0) / pairScores.length;
  const variance = pairScores.reduce((sum, x) => sum + (x - mean) ** 2, 0) / (pairScores.length - 1);
  const margin = 1.96 * Math.sqrt(variance / pairScores.length);
  const percent = (x) => `${(100 * x).toFixed(1)}%`;
  const depth = (who) => {
    const all = games.map((game) => game.depth[who]);
    return (all.reduce((a, b) => a + b, 0) / all.length).toFixed(0);
  };
  const endings = Object.entries(Object.groupBy(games, (game) => game.status))
    .map(([status, all]) => `${status} ${all.length}`).join(", ");
  console.log(`New against ${against}: ${count(1)} won, ${count(0.5)} drawn, ${count(0)} lost`);
  console.log(`Score ${percent(mean)}, 95% range ${percent(mean - margin)} to ${percent(mean + margin)}`);
  console.log(`Positions per turn: new ${depth("new")}, old ${depth("old")}`);
  console.log(`Endings: ${endings}`);
  reportPowers(results);
  console.log(mean - margin > 0.5 ? "KEEP: stronger" : mean + margin < 0.5 ? "DROP: weaker" : "UNPROVEN: no clear difference");
}

/** How each power scored in games where the opponent had picked a different one for that piece. */
function reportPowers(results) {
  const scores = {};
  for (const { drafts, games } of results) {
    const white = games.reduce((sum, game) => sum + game.whiteScore, 0) / games.length;
    for (const type of Object.keys(drafts.w)) {
      if (drafts.w[type] === drafts.b[type]) continue;
      (scores[drafts.w[type]] ??= []).push(white);
      (scores[drafts.b[type]] ??= []).push(1 - white);
    }
  }
  console.log("Powers, by score when the opponent picked another one:");
  for (const [power, all] of Object.entries(scores).sort(([, a], [, b]) => average(b) - average(a))) {
    const margin = 1.96 * Math.sqrt(average(all.map((x) => (x - average(all)) ** 2)) / all.length);
    console.log(`  ${power.padEnd(10)} ${(100 * average(all)).toFixed(0)}% ± ${(100 * margin).toFixed(0)} (${all.length} pairs)`);
  }
}

const average = (all) => all.reduce((a, b) => a + b, 0) / all.length;

async function work() {
  const { temp, ms } = workerData;
  const load = (build, file) => import(pathToFileURL(join(temp, build, file)).href);
  const { applyAction, getResult, legalActions, newGame } = await load("new-build", "game.mjs");
  const { pick, seeded } = await load("new-build", "random.mjs");
  const engines = { new: await load("new-build", "search.mjs"), old: await load("old-build", "search.mjs") };

  function play(start, white, random) {
    const seats = white === "new" ? { w: "new", b: "old" } : { w: "old", b: "new" };
    const asked = { new: 0, old: 0 };
    const turns = { new: 0, old: 0 };
    let state = start;
    let result = getResult(state);
    for (let turn = 0; turn < LONGEST && result.status === "playing"; turn++) {
      const who = seats[state.turn];
      const until = performance.now() + ms;
      const stop = () => {
        asked[who]++;
        return performance.now() >= until;
      };
      turns[who]++;
      state = applyAction(state, engines[who].chooseAction(state, random, stop));
      result = getResult(state);
    }
    const status = result.status === "playing" ? "too long" : result.status;
    const score = status === "checkmate" ? Number(seats[result.winner] === "new") : 0.5;
    const depth = { new: asked.new / Math.max(1, turns.new), old: asked.old / Math.max(1, turns.old) };
    const whiteScore = white === "new" ? score : 1 - score;
    return { score, whiteScore, status, depth };
  }

  parentPort.on("message", (seed) => {
    const random = seeded(seed);
    const drafts = { w: engines.new.chooseDraft(random), b: engines.new.chooseDraft(random) };
    let start = newGame(drafts);
    for (let i = 0; i < OPENING_TURNS; i++) start = applyAction(start, pick(random, legalActions(start)));
    parentPort.postMessage({ drafts, games: [play(start, "new", random), play(start, "old", random)] });
  });
}

if (isMainThread) await main();
else await work();
