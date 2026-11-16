import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { findPokemonCard, findPokemonCards, loadPokemonCardCatalog, pokemonCards } from '../.test-build/core/pokemon-cards.js';
const read = name => JSON.parse(readFileSync(new URL(`../src/data/${name}.json`, import.meta.url), 'utf8'));
const catalog = read('pokemon-cards');
const units = read('pokemon');

test('001~151종이 빠짐없이 중복 없이 선택 가능한 카드로 연결된다', () => {
  assert.equal(pokemonCards.length, 151); assert.equal(units.length, 151);
  assert.equal(new Set(units.map(unit => unit.id)).size, 151);
  for (const [index, card] of pokemonCards.entries()) {
    assert.equal(card.dexNumber, index + 1);
    assert.equal(card.id, `pokemon-${String(index + 1).padStart(3,'0')}`);
    assert.ok(card.nameKo); assert.ok(card.nameEn);
    const unit = units.find(unit => unit.id === card.unitId);
    assert.ok(unit); assert.equal(unit.name, card.nameKo);
    for (const [field, value] of Object.entries(catalog.prototypeProfiles[card.prototypeProfile])) assert.equal(unit[field], value);
    for (const field of ['hp','attack','cost','interval','range']) assert.ok(Number.isFinite(unit[field]) && unit[field] > 0);
  }
});
test('대표 이름과 현행 기본 형태 타입을 확인한다', () => {
  assert.equal(findPokemonCard('pokemon-001').nameKo, '이상해씨');
  assert.equal(findPokemonCard('pokemon-151').nameKo, '뮤');
  assert.equal(findPokemonCard('pokemon-029').nameKo, '니드런♀');
  assert.equal(findPokemonCard('pokemon-032').nameKo, '니드런♂');
  assert.equal(findPokemonCard('pokemon-122').nameKo, '마임맨');
  assert.deepEqual(findPokemonCard('pokemon-035').types, ['fairy']);
  assert.deepEqual(findPokemonCard('pokemon-081').types, ['electric','steel']);
  assert.equal(findPokemonCard('missing'), undefined);
});
test('한글·영문·도감 번호·타입으로 카드 풀을 조회한다', () => {
  assert.equal(findPokemonCards(' 피카츄 ')[0].unitId, 'pikachu');
  assert.equal(findPokemonCards('BULBASAUR')[0].id, 'pokemon-001');
  assert.equal(findPokemonCards('025')[0].nameKo, '피카츄');
  assert.ok(findPokemonCards('', 'water').length > 0);
  assert.ok(findPokemonCards('', 'water').every(card => card.types.includes('water')));
  assert.equal(findPokemonCards('없는이름').length, 0);
  assert.equal(findPokemonCards('피카츄','water').length, 0);
});
test('기존 4종의 수치와 현재 전투 편성 순서는 유지된다', () => {
  assert.deepEqual(read('prototype-roster'), ['pikachu','bulbasaur','charmander','squirtle']);
  for (const [id,hp,attack,cost] of [['pikachu',400,115,12],['bulbasaur',950,65,10],['charmander',400,155,14],['squirtle',1400,50,12]]) {
    const unit = units.find(unit => unit.id === id);
    assert.deepEqual([unit.hp,unit.attack,unit.cost], [hp,attack,cost]);
  }
});
test('불완전한 카드 목록·중복 ID·알 수 없는 타입·버전을 거부한다', () => {
  for (const mutate of [data => data.cards.pop(), data => data.cards[1].id = data.cards[0].id,
    data => data.cards[0].types = ['unknown'], data => data.schemaVersion = 99,
    data => data.cards[0].nameKo = '', data => data.cards[0].prototypeProfile = 'unknown']) {
    const data = structuredClone(catalog); mutate(data);
    assert.throws(() => loadPokemonCardCatalog(data));
  }
});
