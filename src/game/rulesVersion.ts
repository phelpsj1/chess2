/**
 * Which rules a game was played under, saved with every finished game. Add one, with a line here, in
 * every change to what a power or piece can do. A test fails if the rules change without it.
 *
 * 1. The rules when games were first kept. A few games from before 2026-12-31 let an Outrider capture
 *    on its second jump.
 * 2. From 2026-12-31, an Ambusher cannot capture pawns.
 * 3. From 2026-12-31, an Ambusher can capture pawns again, but must stay where it captured one.
 * 4. From 2026-12-31, Vaulter replaces Stonewall. Games begun with Stonewall keep it.
 * 5. From 2026-12-31, a Trickster trades places with a piece that is not a pawn, instead of sacrificing
 *    any piece to take its tile.
 * 6. From 2027-01-01, a Trickster may also trade places with a pawn, and the pawn dies.
 */
export const RULES_VERSION = 6;
