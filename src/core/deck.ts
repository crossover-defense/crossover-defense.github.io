import { findPokemonCard, pokemonCards } from './pokemon-cards.js';

export const DECK_SIZE = 40;
export const HAND_SIZE = 9;
export interface Deck { id: string; name: string; cardIds: string[] }
export type Collection = ReadonlyMap<string, number>;

/** 보유량은 임시 세션 데이터입니다. 덱 편성은 보유 카드를 소모하지 않습니다. */
export function createPrototypeCollection(): Collection {
  return new Map(pokemonCards.map(card => [card.id, 3]));
}
export function countCards(cardIds: readonly string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const id of cardIds) counts.set(id, (counts.get(id) ?? 0) + 1);
  return counts;
}
export function validateDeck(deck: Deck, collection: Collection): string[] {
  const errors: string[] = [];
  if (deck.cardIds.length !== DECK_SIZE) errors.push(`전투에는 정확히 ${DECK_SIZE}장이 필요합니다. 현재 ${deck.cardIds.length}장`);
  for (const [id, count] of countCards(deck.cardIds)) {
    const card = findPokemonCard(id);
    if (!card) errors.push(`존재하지 않는 카드: ${id}`);
    else if (count > (collection.get(id) ?? 0)) errors.push(`${card.nameKo}: 보유량 초과`);
  }
  return errors;
}
export function addDeckCard(deck: Deck, cardId: string, collection: Collection): string | null {
  if (!findPokemonCard(cardId)) return '존재하지 않는 카드입니다.';
  if (deck.cardIds.filter(id => id === cardId).length >= (collection.get(cardId) ?? 0)) return '보유한 수량까지 편성할 수 있습니다.';
  // 40장 초과 편집은 허용합니다. 전투 진입 검증과 편집 허용 범위를 분리합니다.
  deck.cardIds.push(cardId);
  return null;
}
export function removeDeckCard(deck: Deck, cardId: string): void {
  const index = deck.cardIds.lastIndexOf(cardId);
  if (index >= 0) deck.cardIds.splice(index, 1);
}
export function createSampleDeck(): Deck {
  const ids = [25, 1, 4, 7, 2, 5, 8, 12, 16, 19, 27, 37, 43, 54];
  return { id: 'deck-1', name: '첫 번째 탐험', cardIds: ids.flatMap(id => Array<string>(3).fill(`pokemon-${String(id).padStart(3, '0')}`)).slice(0, DECK_SIZE) };
}

export interface HandCard { readonly instanceId: string; readonly cardId: string }
/** 같은 카드 3장도 서로 다른 인스턴스입니다. 사용한 슬롯 한 칸만 자동 보충합니다. */
export class CombatDeck {
  private readonly pile: HandCard[];
  private readonly slots: (HandCard | null)[] = Array<null>(HAND_SIZE).fill(null);
  private readonly spent: HandCard[] = [];
  revision = 0;

  constructor(cardIds: readonly string[], random: () => number = Math.random) {
    this.pile = cardIds.map((cardId, index) => Object.freeze({ instanceId: `card-${index + 1}`, cardId }));
    // Fisher–Yates: 원본 덱 배열은 바꾸지 않고 전투용 복사본만 섞습니다.
    for (let index = this.pile.length - 1; index > 0; index--) {
      const value = random();
      if (!Number.isFinite(value) || value < 0 || value >= 1) throw new Error('난수는 0 이상 1 미만이어야 합니다.');
      const other = Math.floor(value * (index + 1));
      const left = this.pile[index]; const right = this.pile[other];
      if (left && right) { this.pile[index] = right; this.pile[other] = left; }
    }
    for (let index = 0; index < HAND_SIZE; index++) this.slots[index] = this.pile.shift() ?? null;
  }
  get hand(): readonly (HandCard | null)[] { return this.slots.slice(); }
  get remaining(): number { return this.pile.length; }
  get used(): number { return this.spent.length; }
  find(instanceId: string): HandCard | undefined { return this.slots.find(card => card?.instanceId === instanceId) ?? undefined; }
  consume(instanceId: string): boolean {
    const index = this.slots.findIndex(card => card?.instanceId === instanceId);
    const card = this.slots[index];
    if (!card) return false;
    this.spent.push(card);
    this.slots[index] = this.pile.shift() ?? null;
    this.revision++;
    return true;
  }
}
