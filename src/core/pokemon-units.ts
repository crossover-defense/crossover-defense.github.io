import data from '../data/pokemon.json' with { type: 'json' };
import type { Pokemon } from './battle.js';

// UI와 전투가 같은 임시 능력치를 조회합니다. 타입 표시는 상성 판정이 아닙니다.
export const pokemonUnits: readonly Pokemon[] = data.map(item => {
  if (item.terrain !== 'high' && item.terrain !== 'ground') throw new Error(`잘못된 배치 지형: ${item.id}`);
  return { ...item, terrain: item.terrain };
});
const unitsById = new Map(pokemonUnits.map(unit => [unit.id, unit]));
export function findPokemonUnit(id: string): Pokemon | undefined { return unitsById.get(id); }
