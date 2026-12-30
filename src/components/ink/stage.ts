/** Keeps one canvas for ink scenes. Everything here loads apart from the game, because it is large. */
import { newGame } from "@/game";
import { prepare, type ReaperScene, reaperScene, SHOTS } from "./reaperScene";
import { type InkRenderer, inkRenderer } from "./renderer";

/** Drawn at a comic's pace, which also leaves slow phones time to keep up. */
const FRAME_MS = 1000 / 15;
const MAX_WIDTH = 1400;
const MIN_DETAIL = 0.3;
/** Short enough for every shot to be seen. */
const LONGEST_REST_MS = 400;

let canvas: HTMLCanvasElement | null = null;
let renderer: InkRenderer | null = null;
/** Smaller on devices that cannot keep up. */
let detail = 1;
/** A scene is on the canvas, so warming up has to leave it alone. */
let playing = false;

/** Throws where WebGL is missing. */
function open() {
  if (renderer && !renderer.lost()) return { canvas: canvas!, renderer };
  canvas = document.createElement("canvas");
  canvas.className = "cut-ink";
  renderer = inkRenderer(canvas);
  return { canvas, renderer };
}

const pause = () => new Promise((done) => setTimeout(done, 30));

/** Builds the shapes in short steps and draws each shot once, so that the first scene starts at once. */
export async function warmUp() {
  const { renderer: ink } = open();
  while (!playing && prepare()) await pause();
  if (playing) return;
  const plain = { p: "lancer", r: "bastion", n: "reaper", b: "pastor", q: "trickster" } as const;
  const state = newGame({ w: plain, b: plain });
  const { draw } = reaperScene({ old: state, now: state, center: 1, hit: [1], near: "w" });
  await pause();
  if (playing) return;
  ink.size(640, 480);
  // The first picture also prepares the shaders. The second shows how fast this device is.
  for (let i = 0; i < 2; i++) {
    const from = performance.now();
    draw(ink, i, 1);
    while (ink.busy()) await new Promise((done) => setTimeout(done, 5));
    if (playing) return;
    const took = performance.now() - from;
    if (i === 1) detail = Math.min(1, Math.max(MIN_DETAIL, Math.sqrt(FRAME_MS / took)));
  }
}

/** Plays the scene inside `parent`, starting `late` milliseconds in. Returns how to stop it. */
export function playReaper(parent: HTMLElement, what: ReaperScene, startedAt: number): () => void {
  const { canvas: view, renderer: ink } = open();
  playing = true;
  const { draw } = reaperScene(what);
  let tall = 1;
  /** Changing the size wipes the picture, so it waits until the next one is drawn. */
  let resized = true;
  const fit = () => {
    const { clientWidth: w, clientHeight: h } = parent;
    const scale = Math.min(devicePixelRatio || 1, MAX_WIDTH / Math.max(w, h)) * detail;
    ink.size(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)));
    tall = h / w;
  };
  parent.prepend(view);
  let [frame, last, sentAt, rest] = [0, -1, 0, 0];
  const step = () => {
    frame = requestAnimationFrame(step);
    if (ink.busy()) return;
    const now = performance.now();
    if (sentAt) {
      // The last picture is done. A slow one is followed by a longer rest, so that the page can
      // answer presses and hear from the server, and by smaller pictures.
      const took = now - sentAt;
      rest = took > FRAME_MS ? now + Math.min(3 * took, LONGEST_REST_MS) : 0;
      sentAt = 0;
      if (took > 1.5 * FRAME_MS && detail > MIN_DETAIL) {
        detail = Math.max(MIN_DETAIL, detail * 0.7);
        resized = true;
      }
    }
    const index = Math.floor((now - startedAt) / FRAME_MS);
    if (index === last || now < rest) return;
    if (resized) fit();
    resized = false;
    last = index;
    sentAt = now;
    draw(ink, Math.min(SHOTS.end, Math.max(0, (index * FRAME_MS) / 1000)), tall);
  };
  step();
  const onResize = () => {
    resized = true;
  };
  addEventListener("resize", onResize);
  return () => {
    playing = false;
    cancelAnimationFrame(frame);
    removeEventListener("resize", onResize);
    view.remove();
  };
}
