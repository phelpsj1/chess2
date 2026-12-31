import { type Color, type GameState } from "@/game";
import { DRAFT_ORDER } from "../labels";
import { SKINS } from "../skins";
import type { Picture } from "./stage";

/** Sharp enough for a piece twice its size on a sharp screen. */
const SIZE = 256;
const pictures = new Map<string, Picture>();
const asked = new Set<string>();

const canvas = (paint: (c: CanvasRenderingContext2D) => void) => {
  const element = Object.assign(document.createElement("canvas"), { width: SIZE, height: SIZE });
  paint(element.getContext("2d")!);
  return element;
};

function load(code: string, svg: string, flipped = false) {
  if (asked.has(code)) return;
  asked.add(code);
  const image = new Image();
  image.onload = () => {
    const normal = canvas((c) => {
      if (flipped) {
        c.translate(SIZE, SIZE);
        c.rotate(Math.PI);
      }
      c.drawImage(image, 0, 0, SIZE, SIZE);
    });
    // Safari has no filters for canvases, so the black shape is a picture of its own
    const black = canvas((c) => {
      c.drawImage(normal, 0, 0);
      c.globalCompositeOperation = "source-in";
      c.fillRect(0, 0, SIZE, SIZE);
    });
    pictures.set(code, { normal, black });
  };
  image.onerror = () => asked.delete(code);
  const sized = svg.replace(/<svg[^>]*>/, (tag) =>
    tag.replace(/ (width|height)="[^"]*"/g, "").replace("<svg", `<svg width="${SIZE}" height="${SIZE}"`));
  image.src = `data:image/svg+xml,${encodeURIComponent(sized)}`;
}

/** Gets every piece of a game ready to draw. The kings have no power, so theirs come from the page. */
export function loadPictures(drafts: GameState["drafts"], kings: Record<Color, SVGElement>) {
  for (const color of ["w", "b"] as const) {
    load(`${color}K`, new XMLSerializer().serializeToString(kings[color]));
    for (const type of DRAFT_ORDER) {
      const power = drafts[color][type];
      const code = `${color}${type.toUpperCase()}-${power}`;
      load(code, SKINS[power][color]);
      if (power === "stonewall") load(`${code}-flipped`, SKINS[power][color], true);
    }
  }
}

/** The pictures, or null while some of these are not ready. */
export const picturesFor = (codes: Iterable<string | null>) =>
  [...codes].every((code) => !code || pictures.has(code)) ? pictures : null;
