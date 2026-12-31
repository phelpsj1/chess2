import type { Color } from "@/game";

// One look per power, drawn to sit beside react-chessboard's default pieces.
// Each design is one function of a pen, so white and black share the same shapes.
// Leave out ids: many copies of a piece are on the page at once.

type Attributes = Record<string, string | number>;

const pen = (white: boolean) => {
  const fill = white ? "#ffffff" : "#000000";
  const line = white ? "#000000" : "#ffffff"; // interior detail
  const attr = (o: Attributes) => Object.entries(o).map(([k, v]) => ` ${k}="${v}"`).join("");
  const p = (d: string, o: Attributes = {}) => `<path d="${d}"${attr(o)}/>`;
  return {
    // outlined body shape
    P: (d: string) => p(d),
    // interior line, both colours
    L: (d: string, w = white ? 1.5 : 1.2) => p(d, { fill: "none", stroke: line, "stroke-width": w }),
    // light seam, needed only where black parts touch
    seam: (d: string, w = 1.2) => (white ? "" : p(d, { fill: "none", stroke: line, "stroke-width": w })),
    // solid interior detail
    D: (d: string) => p(d, { fill: line, stroke: "none" }),
    // detail in the body colour, on top of D
    U: (d: string) => p(d, { fill, stroke: "none" }),
    C: (x: number, y: number, r: number) => `<circle cx="${x}" cy="${y}" r="${r}"/>`,
    // tube: a thick line with an outline
    T: (d: string, w = 1.8) =>
      p(d, { fill: "none", "stroke-width": w + 2.8 }) + p(d, { fill: "none", stroke: fill, "stroke-width": w }),
    G: (t: string, s: string, sw = 1.5) => `<g transform="${t}" stroke-width="${sw}">${s}</g>`,
  };
};

type Pen = ReturnType<typeof pen>;
type Draw = (c: Pen) => string;

const wrap = (draw: Draw, white: boolean) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 45 45" width="100%" height="100%">` +
  `<g fill="${white ? "#ffffff" : "#000000"}" stroke="#000000" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">` +
  draw(pen(white)) + `</g></svg>`;

// ---- shared base-type geometry ----
const PAWN =
  "M22.5,9C20.29,9 18.5,10.79 18.5,13C18.5,13.89 18.79,14.71 19.28,15.38C17.33,16.5 16,18.59 16,21C16,23.03 16.94,24.84 18.41,26.03C15.41,27.09 11,31.58 11,39.5H34C34,31.58 29.59,27.09 26.59,26.03C28.06,24.84 29,23.03 29,21C29,18.59 27.67,16.5 25.72,15.38C26.21,14.71 26.5,13.89 26.5,13C26.5,10.79 24.71,9 22.5,9Z";
const HORSE_HEAD =
  "M24,18C24.38,20.91 18.45,25.37 16,27C13,29 13.18,31.34 11,31C9.96,30.06 12.41,27.96 11,28C10,28 11.19,29.23 10,30C9,30 6,31 6,26C6,24 12,14 12,14C12,14 13.89,12.1 14,10.5C13.27,9.5 13.5,8.5 13.5,7.5C14.5,6.5 16.5,10 16.5,10L18.5,10C18.5,10 19.28,8 21,7C22,7 22,10 22,10";
const HORSE_NECK = "M22,10C32.5,11 38.5,18 38,39L15,39C15,30 25,32.5 23,18";
const NOSTRIL = "M8.2,25.5a.9,.9 0 1 0 1.8,0a.9,.9 0 1 0 -1.8,0Z";
const EYE = "M15.6,14.4C15.9,15.2 14.9,17 14.1,17.1C13.4,16.6 14.5,14.2 15.6,14.4Z";
const NECK_SHINE = "M25.5,11.6C32.5,13.2 36.6,20.5 36.2,38.6";

const bishopBase = (c: Pen, x: number, w: number) =>
  c.P(`M${x - w},36.2C${x - w * 0.6},35.2 ${x - w * 0.25},36.4 ${x},34.2C${x + w * 0.25},36.4 ${x + w * 0.6},35.2 ${x + w},36.2C${x + w + 1.5},36.6 ${x + w + 2.6},37.2 ${x + w + 3},38C${x + w + 2},39 ${x + w + 1},39 ${x + w},38.6C${x + w * 0.6},37.6 ${x + w * 0.25},39 ${x},37.6C${x - w * 0.25},39 ${x - w * 0.6},37.6 ${x - w},38.6C${x - w - 1},39 ${x - w - 2},39 ${x - w - 3},38C${x - w - 2.6},37.2 ${x - w - 1.5},36.6 ${x - w},36.2Z`);
const bishopCollar = (c: Pen, x: number) =>
  c.P(`M${x - 7.5},32C${x - 5},34.5 ${x + 5},34.5 ${x + 7.5},32C${x + 8},30.5 ${x + 7.5},30 ${x + 7.5},30C${x + 7.5},27.5 ${x + 5},26 ${x + 5},26H${x - 5}C${x - 5},26 ${x - 7.5},27.5 ${x - 7.5},30C${x - 7.5},30 ${x - 8},30.5 ${x - 7.5},32Z`);
const bishopLines = (c: Pen, x: number) => c.L(`M${x - 5},26H${x + 5}M${x - 7.3},30H${x + 7.3}`);
const mitre = (c: Pen, x: number) => c.P(`M${x - 5},26C${x - 10.5},24.5 ${x - 11},14.5 ${x},10.5C${x + 11},14.5 ${x + 10.5},24.5 ${x + 5},26Z`);

const queenBase = (c: Pen) =>
  c.P("M9,26C9,28 10.5,28 11.5,30C12.5,31.5 12.5,31 12,33.5C10.5,34.5 11,36 11,36C9.5,37.5 11,38.5 11,38.5C17.5,39.5 27.5,39.5 34,38.5C34,38.5 35.5,37.5 34,36C34,36 34.5,34.5 33,33.5C32.5,31 32.5,31.5 33.5,30C34.5,28 36,28 36,26C27.5,24.5 17.5,24.5 9,26Z") +
  c.L("M11.5,30C15,29 30,29 33.5,30M12,33.5C18,32.5 27,32.5 33,33.5") +
  c.seam("M10,26.3C17.5,25 27.5,25 35,26.3M11.8,36.6C18,37.6 27,37.6 33.2,36.6");

const rookBase = (c: Pen) => c.P("M9,39V36H36V39Z") + c.P("M12,36V32H33V36Z") + c.seam("M12,35.8H33M13,32H32");

const round = (n: number) => +n.toFixed(2);

// ---- designs ----
const designs: Record<string, Draw> = {
  /** A pawn with a smaller pawn standing behind it. */
  scion: (c) =>
    c.G("translate(20.9,16.2) scale(.59)", c.P(PAWN), 2.5) + c.G("translate(-6.5,0)", c.P(PAWN)) + c.seam("M27.9,38.9C27.8,37.2 27.6,35.9 27.2,34.8"),

  /** A pawn carrying a tall upright lance. */
  lancer: (c) =>
    c.G("translate(-5,0)", c.P(PAWN)) +
    c.P("M33.7,39.5V14H36.3V39.5Z") +
    c.P("M35,3.5C37.5,7 39,10 38.5,12C37.5,14 36,14.5 35,14.5C34,14.5 32.5,14 31.5,12C31,10 32.5,7 35,3.5Z") +
    c.P("M31.5,28.5L33.5,22.5H36.5L38.5,28.5Z") + c.seam("M32.5,28.3H37.5M33,13.4H37"),

  /** A pawn as a highwayman, in a wide tilted hat with a feather trailing behind. */
  rogue: (c) =>
    c.P("M27,10C29,5.5 34,3.5 40,5C38,6 37.8,7 38,8.5C35,8.5 33,10.5 30,13.5Z") +
    c.P(PAWN) +
    c.P("M15.5,13.5C15,8 17,5.5 20,6.5C21.5,7 22.5,7.2 24,6.8C27.5,6 29.5,8.5 29.5,14Z") +
    c.P("M7.5,12.5C13,15.3 28,16 36.5,12C36,17.5 29,19.5 22,19.5C14.5,19.5 8.5,17.5 7.5,12.5Z") +
    c.seam("M15.5,14C20,15 25.5,15 29.8,13.8M17,20.2C20.5,21 24.5,21 28,20.2") + c.L("M17.5,26.5C20.5,28 24.5,28 27.5,26.5"),

  /** A rook with corner turrets and footings braced out along the diagonals. */
  bastion: (c) =>
    c.P("M5,39L11,32H34L40,39Z") + c.P("M15,16H30L32,32H13Z") +
    c.P("M12.5,17L6,8.5L11.5,5.5L15.5,11H19.5V8H25.5V11H29.5L33.5,5.5L39,8.5L32.5,17Z") +
    c.seam("M13,32H32M14.5,17H30.5") + c.L("M22.5,20.5L26,24.5L22.5,28.5L19,24.5Z"),

  /** A rook on a coiled spring. */
  vaulter: (c) =>
    c.P("M10,39.5V36H35V39.5Z") +
    c.T("M14,34L31,29.5L14,25L31,20.5", 1.6) + c.seam("M14,34L31,29.5L14,25L31,20.5", 1.4) +
    c.P("M11.5,21V17H33.5V21Z") + c.P("M9.5,17V5.5H14.5V9H20V5.5H25V9H30.5V5.5H35.5V17Z") +
    c.L("M10.5,13H34.5") + c.seam("M11.5,17H33.5"),

  /** A squat brick wall as wide as the tile, with heavy battlements. */
  stonewall: (c) =>
    c.P("M7.5,34V8.5H14.5V15H19V8.5H26V15H30.5V8.5H37.5V34Z") + c.P("M5,39V34H40V39Z") +
    c.L("M8.5,19.5H36.5M8.5,24.3H36.5M8.5,29H36.5M17,19.5V24.3M28,19.5V24.3M12,24.3V29M22.5,24.3V29M33,24.3V29M17,29V34M28,29V34") + c.seam("M7,34H38"),

  /** A rook with an open gate and a pawn on guard above the battlements. */
  garrison: (c) =>
    c.P("M17,18C17,14.5 19,13 20.3,12.2A4.3,4.3 0 1 1 24.7,12.2C26,13 28,14.5 28,18Z") +
    c.P("M14,22H31V32H14Z") + c.P("M11,22V15.5H15V18H20V15.5H25V18H30V15.5H34V22Z") +
    rookBase(c) + c.seam("M14,22H31M11.8,19.5H33.2M17.8,16.5C18,15 19.5,13.3 21,12.8H24C25.5,13.3 27,15 27.2,16.5") +
    c.D("M19,32V28C19,23.5 26,23.5 26,28V32Z"),

  /** A masked knight looking back the other way, mask ties flying. */
  ambusher: (c) =>
    c.G("translate(45,0) scale(-1,1)",
      c.P("M27,13C31,8 35,7.5 40,8.5C38.5,10 38,11 38,12.5C35,11.5 32,13 29,15.5Z") +
      c.P("M27,14C32,13 37,15 41,20C38.5,20 37,20.5 36,22C34,18.5 31,17 27,17Z") +
      c.P(HORSE_NECK) + c.P(HORSE_HEAD) +
      c.D("M12.3,13.2C17,14.5 23,13.5 28.5,11.8L30.5,16.2C25,18.6 15,20 9.2,18.6Z") +
      c.U("M13.2,15.3L18,15.6C17.4,18 14,18 13.2,15.3Z") + c.D(NOSTRIL) + c.seam("M33,19.5C35.6,24 36.4,30 36.2,38.6")),

  /** A winged knight, ready for a second leap. */
  outrider: (c) =>
    c.G("translate(-2,0)", c.P("M22,10C30,11 34.5,18 34,39L15,39C15,30 25,32.5 23,18") + c.P(HORSE_HEAD) + c.D(EYE) + c.D(NOSTRIL)) +
    c.P("M24,28C23.5,19 30,9.5 42.5,5.5C43,10 41,13.5 37.5,15.5L42.5,15C42,19 39.5,21.5 36,22.5L40.5,23C38.5,28.5 32,32.5 26.5,31.5C25,31 24.2,29.5 24,28Z") +
    c.seam("M25,28.5C25,20 31,11 40,7.5") + c.L("M37.5,15.5C35,17 32.5,17.8 30.5,18.2M36,22.5C33.5,23.6 31.5,24 29.5,24"),

  /** A hollow-eyed knight under the blade of a scythe. */
  reaper: (c) =>
    c.P("M39.4,39.3L34.6,3L37.2,2.7L42,39.3Z") +
    c.P("M38,5.5C26,2 11,4.5 4,15.5C14,10 26,9.5 38.8,11Z") + c.seam("M34.7,5.6L35.4,10.2") +
    c.G("translate(0,8) scale(.8)", c.P(HORSE_NECK) + c.P(HORSE_HEAD) + c.D("M12.3,17C13,13.4 17.4,12.6 18.4,15C19,17.8 15,20.4 13,19.7C12.2,19.2 12.1,18 12.3,17Z") + c.D(NOSTRIL) + c.seam(NECK_SHINE, 1.7), 1.87),

  /** A bishop beside a shepherd's crook. */
  pastor: (c) =>
    bishopBase(c, 17, 10) + bishopCollar(c, 17) + mitre(c, 17) + c.C(17, 8, 2.5) + bishopLines(c, 17) + c.L("M17,15.5V20.5M14.5,18H19.5") +
    c.T("M36,38V11A4.4,4.4 0 0 0 27.4,10.5C27.2,13 29.5,14 31,12.8"),

  /** A bishop with a halo. */
  saint: (c) =>
    bishopBase(c, 22.5, 13.5) + bishopCollar(c, 22.5) + c.P("M17.5,26C12,23.5 13,17.5 22.5,12.5C32,17.5 33,23.5 27.5,26Z") +
    bishopLines(c, 22.5) + c.L("M22.5,16.5V22.5M19.5,19.3H25.5") +
    c.T("M12.5,6.8A10,2.8 0 1 0 32.5,6.8A10,2.8 0 1 0 12.5,6.8Z", 1.3),

  /** A bishop whose mitre has caught fire. */
  zealot: (c) =>
    bishopBase(c, 22.5, 13.5) + bishopCollar(c, 22.5) +
    c.P("M17.5,26C9.5,23 9.5,16 12.5,10.5C13.5,13.5 14.5,14.5 16.3,15C15.8,10 19,6 24.5,3C24,7.5 26,9.5 27.8,12.5C28.8,11.5 29.3,10 29.3,8C34.5,13.5 35,23 27.5,26Z") +
    bishopLines(c, 22.5) + c.L("M22.5,14.5V21.5M19,18H26"),

  /** A queen in a winged crown. */
  valkyrie: (c) =>
    ["", "translate(45,0) scale(-1,1)"].map((t) => c.G(t || "translate(0,0)",
      c.P("M13,26.5C9.5,26 7,24 5.5,20.5L8,20.5C5.5,18.5 3.8,16 3.2,12.8L6,13.2C4,11 3,8 3,4.5C9,6.5 12.5,10.5 14,16L15,25Z") + c.L("M6,13.2C8.5,14 10.5,15.4 12,17.5M8,20.5C9.8,20.7 11.3,21.3 12.5,22.3"))).join("") +
    c.P("M12,25.5L15.5,12L19.5,20L22.5,9L25.5,20L29.5,12L33,25.5C26,24.5 19,24.5 12,25.5Z") +
    c.seam("M12.6,24L15.5,13M32.4,24L29.5,13") + c.C(22.5, 7, 2) + queenBase(c),

  /** A queen in a jester's cap with bells. */
  trickster: (c) =>
    c.P("M9,26C10.5,21 9.5,17 5,18C5.5,9 15,7.5 18.5,16.5C18.5,12 20,9.5 22.5,7C25,9.5 26.5,12 26.5,16.5C30,7.5 39.5,9 40,18C35.5,17 34.5,21 36,26C27.5,24.5 17.5,24.5 9,26Z") +
    c.L("M18.5,16.5L17,24M26.5,16.5L28,24") + c.C(5, 20, 2.2) + c.C(40, 20, 2.2) + c.C(22.5, 6, 2.2) + queenBase(c),

  /** A queen in a crown of blazing rays. */
  regent: (c) => {
    const pts: string[] = [];
    const at = (r: number, deg: number) => { const a = (deg * Math.PI) / 180; return `${round(22.5 - r * Math.cos(a))},${round(25 - r * Math.sin(a))}`; };
    for (let i = 0; i < 7; i++) { if (i) pts.push(at(11.5, 12 + 26 * i - 13)); pts.push(at(20, 12 + 26 * i)); }
    return c.P(`M9,26L${pts.join("L")}L36,26C27.5,24.5 17.5,24.5 9,26Z`) + c.L("M14.5,24A8,8 0 0 1 30.5,24") + queenBase(c);
  },
};

/** Finished SVG for every power, keyed by variant id. */
export const SKINS: Record<string, Record<Color, string>> = Object.fromEntries(
  Object.entries(designs).map(([id, draw]) => [id, { w: wrap(draw, true), b: wrap(draw, false) }]),
);
