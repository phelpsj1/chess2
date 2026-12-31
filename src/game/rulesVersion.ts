/**
 * Which rules a game was played under, saved with every finished game. Add one, with a line here, in
 * every change to what a power or piece can do. A test fails if the rules change without it.
 *
 * 1. The rules when games were first kept. A few games from before 2026-12-31 let an Outrider capture
 *    on its second jump.
 * 2. From 2026-12-31, an Ambusher cannot capture pawns.
 */
export const RULES_VERSION = 2;
