# Chess Two rules (draft 3)

Standard chess, except each player picks 1 of 3 variants for each piece type before the game. The pick applies to every piece of that type for the whole match. Kings are standard and have no variants.

How to read this file:
- **Rule** is Joe's rule.
- **Ruling** fills a gap in the rule. Rulings can change as we playtest. If code and this file disagree, this file wins.

## Pawn

### Scion
- Rule: Upon capturing a non-pawn piece, leave a pawn on the previous tile.
- Ruling: The new pawn is a Scion of the same color. There is no cap on the number of pawns.

### Lancer
- Rule: Move up to 3 tiles on the first step. Immune to en passant.
- Ruling: Every tile passed through and landed on must be empty. Lancers can still capture other pawns en passant.

### Rogue
- Rule: Can move and take backwards.
- Ruling: One tile straight back without capturing, or one tile diagonally back to capture. No long step backwards. En passant is forwards only.

## Rook

### Bastion
- Rule: May move one tile diagonally. Cannot capture this way.

### Vaulter
- Rule: May jump over one friendly piece. Cannot capture this way.
- Ruling: It otherwise moves and captures like a normal rook. After the jump it may land on any empty tile beyond that piece, up to the next piece on the line. The jumped piece may be any distance away and may be the king.
- Ruling: It cannot jump enemy pieces, or two pieces in one move. A jump attacks nothing, so it gives no check.

### Garrison
- Rule: Upon taking a non-pawn piece, if you have a dead pawn, revive it at the rook's original tile.
- Ruling: "Original tile" is where the rook stood before this capture. The revive is automatic. No revive if that tile is on the pawn's promotion rank.

## Knight

### Ambusher
- Rule: After capturing, may move back to the original tile without costing a move.
- Rule: May not move back after capturing a pawn.
- Ruling: Every pawn counts, whichever variant it is. A pawn that has promoted is no longer a pawn, so the Ambusher may move back after capturing it.
- Ruling: Decided as part of the same turn. Your king must be safe both after the capture and after the return, so a pinned Ambusher cannot capture and jump back.

### Outrider
- Rule: Upon moving to an empty tile, may move an additional time in the same direction. The second jump cannot capture.
- Ruling: One extra jump at most, using the same L shape in the same direction. Both landing tiles must be empty. The first jump may capture, but that ends the move.
- Ruling: Your king only needs to be safe where the Outrider finally lands. A second jump may block a check, even if the king is still in check after the first.

### Reaper
- Rule: May sacrifice this as a move to destroy all pieces in a 1 tile radius.
- Ruling: See Blasts.

## Bishop

### Pastor
- Rule: May move one tile vertically or horizontally. Cannot capture this way.

### Saint
- Rule: When another non-king piece is captured, may use the next move to sacrifice this and revive the piece on the bishop's tile. For a queen, both bishops must be sacrificed and the opponent chooses which bishop's tile it is revived on.
- Ruling: Only for your own piece, and only on the turn right after the capture. Pieces lost to blasts or sacrifices do not count. A pawn cannot be revived on its promotion rank. A captured promoted piece is revived as the promoted piece, so a promoted queen costs two bishops.
- Ruling: Reviving a queen needs two bishops on the board. If you have more than two, you choose which two to sacrifice. The revive is legal only if your king would be safe with either tile, so the opponent's choice can never leave you in check.
- Ruling: One Saint may revive the other on its own tile. The board stays the same and the turn is used.

### Zealot
- Rule: Upon hitting the side of the board, may continue in a perpendicular direction, but must move as many tiles as possible.
- Ruling: The bounce is optional, with one bounce per move and none out of a corner. If you bounce, the bishop must travel until it captures the first enemy in its path, stops before a friendly piece, or reaches another edge.

## Queen

### Valkyrie
- Rule: May also move as a basic knight.

### Trickster
- Rule: As a move, may trade places with one of your own pieces at any distance. Nothing is lost, unless it is a pawn: then the pawn dies.
- Ruling: Never with the king or a flipped rook.
- Ruling: With a pawn, the queen lands on the pawn's tile and her old tile is left empty. Any of your pawns will do, also one that just made its long first step. She gets none of a pawn's rights: no long first step, no promotion, and she cannot be taken en passant.
- Ruling: The swap attacks nothing, so threatening it gives no check, though the position after it can. Your own king must be safe afterwards.
- Ruling: With any other piece it is not a capture, sacrifice or revive. With a pawn it is a sacrifice, not a capture: the pawn counts as dead, so a Garrison can bring it back later, but a Saint cannot. Either way no powers trigger, and a Saint can no longer revive a piece captured before it.
- Ruling: A rook swapped off its home corner can no longer castle, and a rook swapped onto a corner cannot either.
- Ruling: It may trade places with another queen. The board stays the same and the turn is used.

### Regent
- Rule: May sacrifice this as a move to destroy all pieces in a 2 tile radius.
- Ruling: See Blasts.

## Shared rulings

- **First step:** The long first step (2 tiles, or up to 3 for Lancer) is only for original pawns that have never moved. Pawns created by Scion or revived by Garrison or Saint never get it.
- **Blasts:** Radius is a square area, so radius 1 is the 8 surrounding tiles and radius 2 is up to 24. Blasts destroy pieces of both colors, including kings. Destroyed pieces do not trigger their own powers.
- **Blasts and kings:** An enemy king inside the blast radius of a Reaper or Regent is in check, because the next move could destroy it. A king cannot move into, castle through or stay in that radius. You cannot set off a blast that would destroy your own king, and a blast you cannot legally set off for that reason does not give check. A pin is not such a reason: a Reaper or Regent still gives check if its blast would only expose your king to another piece.
- **Dead pieces:** Captured, blasted and sacrificed pieces all count as dead. A pawn that promoted is not a dead pawn.
- **Check:** Every way of capturing by moving counts as an attack, including Zealot bounces. Blast radius counts too, as described above. Non-capturing moves, such as Outrider second jumps, do not.
- **King safety:** No action may leave your own king in check, including blasts, sacrifices and revives.
- **Checkmate and stalemate:** Declared only when no legal action of any kind exists, including sacrifices and revives.
- **Finishing blast:** When a Reaper or Regent helps give the checkmate, the game is won at once, but the winner may still set it off to destroy the king. This is only for show: the result does not change, and the losing side gets no more moves.
- **Castling:** Allowed with any rook variant under normal rules, unless the rook was revived.
- **Promotion:** To your drafted variant of queen, rook, bishop or knight.
- **Draft:** Both players pick in secret, then picks are revealed together. Both may pick the same variants.
- **Draws:** Threefold repetition and the 50-move rule apply. Any sacrifice or revive resets the 50-move count. A Trickster swap does not, unless a pawn dies. Both draws are automatic. There is no automatic draw for having too few pieces to mate.
- **Draw offers:** Either player may offer a draw at any time, and the game is drawn if the opponent accepts. An offer stands until the opponent declines it or plays a move. A player who has offered must play a move before offering again.
- **Repetition:** Positions match only if the board, turn, castling rights, en passant, unmoved pawns, dead pieces and any available revive all match.

## Retired powers

- **Stonewall (rook), until 2026-12-31:** Could spend a turn to flip upside down for good. A flipped rook blocks movement, attacks nothing, cannot move, castle or be taken, and survives every blast. Its owner cannot swap it with Trickster. It can no longer be drafted, but games begun with it keep these rules, and flips and flipped rooks count for repetition, the 50-move rule and stalemate there.
- **Trickster (queen), its power until 2026-12-31:** Could sacrifice any of your own pieces except the king and take its tile, at any distance. For a short time after that it could not trade places with a pawn at all. Games begun under either use the new power from now on, and sacrifices already made still replay.

## Watch in playtesting

- Ambusher can take defended pieces and leave safely. It has to stay after taking a pawn. For a short time on 2026-12-31 it could not take pawns at all. If it dominates, make returning home cost the next turn.
- Scion can promote by capturing and leave another pawn one step from promotion.
- Vaulter can bring its rooks out on the first move, over its own pawns. Watch whether that makes it stronger than Bastion.
- Regent checks any king within 2 tiles, and that check cannot be blocked. If it dominates, cut the radius to 1 or stop blasts from giving check.
