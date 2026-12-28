import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { addDeckCard, CombatDeck, countCards, createPrototypeCollection, createSampleDeck, removeDeckCard, validateDeck } from '../.test-build/core/deck.js';
import { BattleSession } from '../.test-build/core/battle-session.js';
import { pokemonUnits } from '../.test-build/core/pokemon-units.js';
const stage = JSON.parse(readFileSync(new URL('../src/data/stage.json', import.meta.url), 'utf8'));
const owned = createPrototypeCollection();

test('151종 각 3장을 보유하며 예제 덱은 정확히 40장으로 유효하다', () => {
  assert.equal(owned.size, 151); assert.ok([...owned.values()].every(count => count === 3));
  const deck = createSampleDeck(); assert.equal(deck.cardIds.length,40);
  assert.deepEqual(validateDeck(deck, owned), []);
  assert.ok([...countCards(deck.cardIds).values()].every(count => count <= 3));
});
test('39/41장도 편집 가능하지만 전투에는 들어갈 수 없다', () => {
  const deck = createSampleDeck(); deck.cardIds.pop();
  assert.ok(validateDeck(deck,owned).length);
  assert.throws(() => new BattleSession(stage,pokemonUnits,deck,owned));
  assert.equal(addDeckCard(deck,'pokemon-151',owned),null);
  assert.deepEqual(validateDeck(deck,owned),[]);
  assert.equal(addDeckCard(deck,'pokemon-151',owned),null); assert.equal(deck.cardIds.length,41);
  assert.ok(validateDeck(deck,owned).length);
  assert.throws(() => new BattleSession(stage,pokemonUnits,deck,owned));
});
test('보유 3장 초과/없는 카드는 추가하지 않고 제거는 한 장씩 한다', () => {
  const deck = {id:'test',name:'test',cardIds:[]};
  for(let index=0;index<3;index++) assert.equal(addDeckCard(deck,'pokemon-025',owned),null);
  assert.ok(addDeckCard(deck,'pokemon-025',owned)); assert.equal(deck.cardIds.length,3);
  assert.ok(addDeckCard(deck,'missing',owned));
  removeDeckCard(deck,'pokemon-025'); assert.equal(deck.cardIds.length,2);
  assert.equal(owned.get('pokemon-025'),3);
});
test('전투는 원본 덱을 보존하고 인스턴스 ID가 다른 아홉 장을 드로우한다', () => {
  const deck = createSampleDeck(); const before = [...deck.cardIds];
  const cards = new CombatDeck(deck.cardIds,()=>0.5);
  assert.deepEqual(deck.cardIds,before); assert.equal(cards.hand.length,9);
  assert.equal(cards.remaining,31); assert.equal(cards.used,0);
  assert.equal(new Set(cards.hand.map(card=>card.instanceId)).size,9);
  const first = cards.hand[0]; assert.ok(cards.consume(first.instanceId));
  assert.equal(cards.hand.length,9); assert.equal(cards.remaining,30); assert.equal(cards.used,1);
  assert.notEqual(cards.hand[0].instanceId,first.instanceId);
  assert.equal(cards.consume(first.instanceId),false); assert.equal(cards.remaining,30);
});
test('덱 소진 시 묘지를 섞어 재구성하고 40장 전체의 수가 보존된다', () => {
  const cards = new CombatDeck(createSampleDeck().cardIds,()=>0.25);
  for(let used=0;used<100;used++) {
    const card = cards.hand.find(Boolean); assert.ok(cards.consume(card.instanceId));
    assert.equal(cards.hand.length,9);
    assert.equal(cards.remaining+cards.graveyard.length+cards.fieldCards.length+cards.hand.filter(Boolean).length,40);
  }
  assert.equal(cards.used,100); assert.ok(cards.reshuffles>=3);
  assert.ok(cards.hand.every(Boolean));
});
test('선택한 덱만 손패에 들어가고 실패 배치는 카드/코스트를 소모하지 않는다', () => {
  const deck = createSampleDeck();
  const session = new BattleSession(stage,pokemonUnits,deck,owned,()=>0.5);
  assert.ok(session.cards.hand.every(card=>deck.cardIds.includes(card.cardId)));
  const card = session.cards.hand[0]; const cost = session.battle.cost;
  assert.ok(session.deployCard(card.instanceId,-1,-1,'east'));
  assert.equal(session.battle.cost,cost); assert.equal(session.cards.remaining,31); assert.equal(session.cards.used,0);
  assert.ok(session.deployCard('missing',1,2,'east'));
});
test('카드 한 장 배치 성공 → 자동 드로우, 철수와 재입장은 원본 덱을 변경하지 않는다', () => {
  const deck = createSampleDeck(); const before = [...deck.cardIds];
  const session = new BattleSession(stage,pokemonUnits,deck,owned,()=>0.999999);
  const card = session.cards.hand[0]; assert.equal(card.cardId,'pokemon-025');
  assert.equal(session.deployCard(card.instanceId,2,1,'south'),null);
  assert.equal(session.cards.remaining,30); assert.equal(session.cards.used,1); assert.equal(session.battle.cost,12);
  assert.ok(session.deployCard(card.instanceId,3,1,'south'));
  const duplicate = session.cards.hand.find(card=>card?.cardId==='pokemon-025'); assert.ok(duplicate);
  assert.ok(session.deployCard(duplicate.instanceId,3,1,'south'));
  assert.equal(session.cards.remaining,30);
  session.retreat(session.battle.units[0].id);
  assert.equal(session.cards.used,1); assert.deepEqual(deck.cardIds,before);
  const again = new BattleSession(stage,pokemonUnits,deck,owned,()=>0.1);
  assert.equal(again.cards.remaining,31); assert.equal(again.cards.used,0); assert.equal(again.battle.units.length,0);
});
test('종료된 전투에서는 카드를 사용하거나 덱 잔량을 바꾸지 않는다', () => {
  const session = new BattleSession(stage,pokemonUnits,createSampleDeck(),owned,()=>0.999999);
  session.battle.status='won';
  assert.ok(session.deployCard(session.cards.hand[0].instanceId,2,1,'east'));
  assert.equal(session.cards.remaining,31); assert.equal(session.cards.used,0);
});
