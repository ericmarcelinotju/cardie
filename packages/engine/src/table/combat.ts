import type { PlacedCard, PlayerId } from '../board/board';
import type { Combat } from '../board/board-layout';
import type { CardId } from '../card/card';

export interface BattleOutcome {
  destroyed: CardId[];
  damage: { player: PlayerId; amount: number }[];
}

const isTurned = (placed: PlacedCard) => placed.rotation === 90 || placed.rotation === 270;

const statOf = (placed: PlacedCard, attribute: string) => {
  const value = placed.card.face.attributes[attribute];
  return typeof value === 'number' ? value : 0;
};

/**
 * Against an upright card, the lower stat is destroyed (both on a tie) and its owner takes the difference.
 * Against a turned (defending) card, the defender is destroyed only by a higher attack and nobody takes damage,
 * unless the attack was lower: then the attacker's owner takes the difference.
 */
export function battle(attacker: PlacedCard, target: PlacedCard, combat: Combat): BattleOutcome {
  const attack = statOf(attacker, combat.attack);
  const turned = isTurned(target);
  const guard = statOf(target, turned ? combat.defense.turned : combat.defense.upright);
  const gap = Math.abs(attack - guard);
  const destroyed: CardId[] = [];
  const damage: BattleOutcome['damage'] = [];
  if (attack > guard) {
    destroyed.push(target.card.id);
    if (!turned) damage.push({ player: target.placedBy, amount: gap });
  } else if (attack < guard) {
    if (!turned) destroyed.push(attacker.card.id);
    damage.push({ player: attacker.placedBy, amount: gap });
  } else if (!turned) {
    destroyed.push(attacker.card.id, target.card.id);
  }
  return { destroyed, damage: damage.filter((hit) => hit.amount > 0) };
}

export const canAttack = (placed: PlacedCard) => placed.faceUp && !isTurned(placed);
