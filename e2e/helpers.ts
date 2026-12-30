import { expect, type Page } from "@playwright/test";

export type Army = [pawn: string, rook: string, knight: string, bishop: string, queen: string];
export const PLAIN: Army = ["Lancer", "Bastion", "Ambusher", "Pastor", "Trickster"];

/** The plain army with some powers swapped in. */
export function army(changes: { p?: string; r?: string; n?: string; b?: string; q?: string }): Army {
  const [p, r, n, b, q] = PLAIN;
  return [changes.p ?? p, changes.r ?? r, changes.n ?? n, changes.b ?? b, changes.q ?? q];
}

export async function draft(page: Page, picks: Army) {
  for (const name of picks) await page.getByText(name, { exact: true }).click();
  await page.getByRole("button", { name: "Lock in picks" }).click();
}

/** Drives one player's board. */
export class Board {
  constructor(readonly page: Page) {}

  tile = (name: string) => this.page.locator(`[data-square="${name}"]`);
  tap = (name: string) => this.tile(name).click();
  press = (name: string | RegExp) => this.page.getByRole("button", { name }).click();
  headline = () => this.page.getByTestId("headline");

  /** Plays moves written like "e2e4", waiting for each to land. */
  async play(...moves: string[]) {
    for (const move of moves) {
      const [from, to] = [move.slice(0, 2), move.slice(2)];
      await this.tap(from);
      await this.tap(to);
      await this.expectEmpty(from);
    }
  }

  /** The popup with this title. */
  popup = (title: string) => this.page.getByRole("dialog", { name: title });
  /** Checks what the result popup says, then closes it to get back to the board. */
  async closeResult(title: string, reason: string) {
    await expect(this.popup(title)).toContainText(reason);
    await this.press("See the board");
    await expect(this.popup(title)).toHaveCount(0);
  }

  /** `piece` is a color and type like "wN", or a full name like "wR-stonewall-flipped". */
  async expectPiece(tile: string, piece: string) {
    const name = piece.includes("-") ? piece : new RegExp(`^${piece}(-[a-z]+)?$`);
    await expect(this.tile(tile).locator("[data-piece]")).toHaveAttribute("data-piece", name);
  }
  async expectEmpty(...tiles: string[]) {
    for (const tile of tiles) await expect(this.tile(tile).locator("[data-piece]")).toHaveCount(0);
  }
  /** Checks a move is refused: the piece stays where it was. */
  async expectRefused(from: string, to: string) {
    await this.tap(from);
    const before = await this.headline().innerText();
    await this.tap(to);
    await expect(this.tile(from).locator("[data-piece]")).toHaveCount(1);
    await expect(this.headline()).toHaveText(before);
  }
}

/** Drafts for both players on one device and opens the board. */
export async function startLocal(page: Page, white: Army = PLAIN, black: Army = PLAIN) {
  await page.goto("./local");
  await draft(page, white);
  await page.getByRole("button", { name: /Black, start/ }).click();
  await draft(page, black);
  await page.getByRole("button", { name: "Start game" }).click();
  await expect(page.getByTestId("headline")).toHaveText("White to move");
  return new Board(page);
}

/** Lists every animation the open page starts from now on. */
export async function recordMotion(page: Page) {
  await page.evaluate(() => {
    const started: string[] = [];
    Object.assign(window, { started });
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (frames, options) {
      started.push((frames as Keyframe[]).map((frame) => frame.transform ?? "").join(" > "));
      return animate.call(this, frames, options);
    };
  });
  return {
    /** What moved since the last call. */
    take: () => page.evaluate(() => (window as unknown as { started: string[] }).started.splice(0)),
  };
}
