import { describe, expect, it } from "vitest";
import { allPowers, applyAction, type DraftType, type GameState } from "@/game";
import { isLegal } from "@/game/testing/play";
import { diagramFor, EXAMPLES } from "./examples";
import { DRAFT_ORDER } from "./labels";

const ALL = DRAFT_ORDER.flatMap((type) => allPowers(type).map((id) => [id, type] as [string, DraftType]));

describe("example diagrams", () => {
  it("cover every power, and nothing else", () => {
    expect(Object.keys(EXAMPLES).sort()).toEqual(ALL.map(([id]) => id).sort());
  });

  it.each(ALL)("%s shows something only that power can do", (id, type) => {
    const { before, after, added, tiles, piece, plays } = diagramFor(type, id);
    expect(before.board[piece]).toMatchObject({ type, color: "w" });
    expect(tiles).toContain(piece);
    if (!after) {
      expect([...added].filter((tile) => tiles.includes(tile))).not.toEqual([]);
      return;
    }
    const { action, also } = EXAMPLES[id];
    expect(isLegal(before, action!)).toBe(true);
    if (also) expect(isLegal(before, also)).toBe(true);
    // With a basic piece the same action is impossible or ends differently
    const plain: GameState = { ...before, drafts: { ...before.drafts, w: { ...before.drafts.w, [type]: "basic" } } };
    const same = isLegal(plain, action!) &&
      JSON.stringify(applyAction(plain, action!).board) === JSON.stringify(after.board);
    expect(same).toBe(false);
    // Everything that changes is in view
    for (const play of plays) {
      before.board.forEach((old, tile) => {
        if (JSON.stringify(old) !== JSON.stringify(play.after.board[tile])) expect(tiles).toContain(tile);
      });
    }
  });

  it.each(ALL)("%s plays its power", (id, type) => {
    const { plays, piece } = diagramFor(type, id);
    expect(plays.length).toBeGreaterThan(0);
    for (const { motion } of plays) {
      expect([...motion.slides.map(([from]) => from), ...motion.vanish, ...motion.flips]).toContain(piece);
    }
  });

  it("marks the tiles a power adds", () => {
    const added = (type: DraftType, id: string) => {
      const { added, tiles } = diagramFor(type, id);
      return [...added].filter((tile) => tiles.includes(tile)).length;
    };
    expect(added("p", "lancer")).toBe(1);
    expect(added("p", "rogue")).toBe(2);
    expect(added("r", "bastion")).toBe(4);
    expect(added("r", "vaulter")).toBe(3);
    expect(added("b", "zealot")).toBe(1);
    expect(added("q", "valkyrie")).toBe(8);
  });
});
