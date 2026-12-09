import type { PlacedCard, PlayerId } from '../board/board';
import type { TricksConfig } from '../board/turn-config';

/** Highest trump wins; with no trump played, the highest card of the led attribute (e.g. suit) wins. */
export function trickWinner(played: readonly PlacedCard[], { follow, rank, trump }: TricksConfig): PlayerId | null {
  const lead = played[0]?.card.face.attributes[follow];
  const isTrump = (placed: PlacedCard) => !!trump && placed.card.face.attributes[trump.attribute] === trump.value;
  const trumps = played.filter(isTrump);
  const contenders = trumps.length ? trumps : played.filter((p) => p.card.face.attributes[follow] === lead);
  const rankOf = (placed: PlacedCard) => {
    const value = placed.card.face.attributes[rank];
    return typeof value === 'number' ? value : Number.NEGATIVE_INFINITY;
  };
  const best = contenders.reduce<PlacedCard | null>(
    (top, placed) => (top === null || rankOf(placed) > rankOf(top) ? placed : top),
    null,
  );
  return best?.placedBy ?? null;
}
