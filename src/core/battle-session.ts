import { Battle } from './battle.js';
import type { Direction, Pokemon, Stage } from './battle.js';
import { CombatDeck, validateDeck } from './deck.js';
import type { Collection, Deck } from './deck.js';
import { findPokemonCard } from './pokemon-cards.js';

/** 카드 사용과 배치를 한 처리로 묶어 실패/취소 시 잘못된 드로우를 막습니다. */
export class BattleSession {
  readonly battle: Battle;
  readonly cards: CombatDeck;
  constructor(stage: Stage, units: readonly Pokemon[], deck: Deck, collection: Collection, random: () => number = Math.random) {
    const errors = validateDeck(deck, collection);
    if (errors.length) throw new Error(errors.join('\n'));
    for (const id of deck.cardIds) {
      const card = findPokemonCard(id);
      if (!card || !units.some(unit => unit.id === card.unitId)) throw new Error(`전투 유닛 데이터 누락: ${id}`);
    }
    this.battle = new Battle(stage, units);
    this.cards = new CombatDeck(deck.cardIds, random);
  }
  deployCard(instanceId: string, x: number, y: number, direction: Direction): string | null {
    const handCard = this.cards.find(instanceId);
    const definition = handCard && findPokemonCard(handCard.cardId);
    if (!definition) return '손패에 없는 카드입니다.';
    const error = this.battle.deploy(definition.unitId, x, y, direction);
    if (error) return error;
    // 배치 성공 뒤에만 사용/자동 드로우합니다. 철수/사망으로 사용한 카드는 돌아오지 않습니다.
    this.cards.consume(instanceId);
    return null;
  }
}
