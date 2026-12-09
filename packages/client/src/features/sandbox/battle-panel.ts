import type { BoardCardView, TableView } from '@tabletop/engine';
import { el } from '../../shared/dom';
import { t } from '../../shared/i18n';

type AttackTarget = { cardId: string } | { playerId: string };

const nicknameOf = (view: TableView, id: string) => view.players.find((p) => p.id === id)?.nickname ?? '?';
const titleOf = (card: BoardCardView | undefined) => card?.face?.title ?? t.battle.faceDownCard;

function battleCards(view: TableView): { zoneId: string; card: BoardCardView }[] {
  const combat = view.board?.layout.combat;
  if (!combat || !view.board) return [];
  return combat.zones.flatMap((zoneId) => (view.board?.cards[zoneId] ?? []).map((card) => ({ zoneId, card })));
}

/** The attack waiting for an answer, with Resolve / Cancel for the players in it and the host. */
export function battlePanel(view: TableView, onResolve: () => void, onCancel: () => void): HTMLElement | null {
  const battle = view.battle;
  if (!battle) return null;
  const cards = battleCards(view).map(({ card }) => card);
  const attacker = cards.find((card) => card.id === battle.attackerId);
  const targetCard = cards.find((card) => card.id === battle.targetId);
  const target =
    battle.targetId === null
      ? nicknameOf(view, battle.targetPlayer)
      : t.battle.theirCard(nicknameOf(view, battle.targetPlayer), titleOf(targetCard));
  const isHost = view.players.some((p) => p.id === view.you && p.isHost);
  const involved = isHost || view.you === battle.by || view.you === battle.targetPlayer;
  return el(
    'section',
    { class: 'panel your-turn', 'aria-live': 'polite' },
    el('h2', {}, t.battle.title),
    el('p', {}, el('strong', {}, t.battle.declared(nicknameOf(view, battle.by), titleOf(attacker), target))),
    el('p', { class: 'muted' }, t.battle.answer),
    involved
      ? el(
          'div',
          { class: 'row' },
          el('button', { type: 'button', class: 'primary', onClick: onResolve }, t.battle.resolve),
          el('button', { type: 'button', onClick: onCancel }, t.battle.cancel),
        )
      : null,
  );
}

/** Attack buttons for a selected card of yours that can fight: one per enemy card, or the player if unguarded. */
export function attackControls(
  view: TableView,
  card: BoardCardView,
  onAttack: (target: AttackTarget) => void,
): HTMLElement | null {
  const fighters = battleCards(view);
  const mine = fighters.some((fighter) => fighter.card.id === card.id) && card.placedBy === view.you;
  const turned = card.rotation === 90 || card.rotation === 270;
  const myTurn = view.turns === null || view.turns.current === view.you;
  const ready = card.faceUp && !turned && !view.attacked.includes(card.id) && !view.battle && myTurn;
  if (!mine || !ready) return null;
  const enemies = fighters.filter((fighter) => fighter.card.placedBy !== view.you);
  const unguarded = view.players.filter(
    (p) => p.id !== view.you && !enemies.some((fighter) => fighter.card.placedBy === p.id),
  );
  return el(
    'div',
    { class: 'row wrap' },
    ...enemies.map(({ card: enemy }) =>
      el(
        'button',
        { type: 'button', onClick: () => onAttack({ cardId: enemy.id }) },
        t.battle.attack(t.battle.theirCard(nicknameOf(view, enemy.placedBy), titleOf(enemy))),
      ),
    ),
    ...unguarded.map((p) =>
      el('button', { type: 'button', onClick: () => onAttack({ playerId: p.id }) }, t.battle.attackPlayer(p.nickname)),
    ),
  );
}
