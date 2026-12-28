import data from '../data/skills.json' with { type: 'json' };
import assignments from '../data/pokemon-skills.json' with { type: 'json' };
import { findPokemonCard } from './pokemon-cards.js';
import type { Point } from './battle.js';

export interface Skill {
  readonly id: string; readonly name: string; readonly ppCost: number;
  readonly side: 'enemy' | 'ally'; readonly scope: 'single' | 'area' | 'all';
  readonly effect: 'damage' | 'attack-buff'; readonly power: number; readonly radius: number; readonly duration: number;
}
export type SkillTarget = { kind: 'enemy' | 'ally'; id: number } | { kind: 'point'; x: number; y: number };
export interface SkillPreview {
  skill: Skill; point: Point | null; enemyIds: number[]; unitIds: number[]; error: string | null;
}
export const skills: readonly Skill[] = data.map(item => {
  if ((item.side !== 'enemy' && item.side !== 'ally') || !['single','area','all'].includes(item.scope)
    || (item.effect !== 'damage' && item.effect !== 'attack-buff') || !Number.isInteger(item.ppCost) || item.ppCost < 1 || item.ppCost > 5
    || !Number.isFinite(item.power) || item.power <= 0 || !Number.isFinite(item.radius) || item.radius < 0
    || !Number.isFinite(item.duration) || item.duration < 0 || (item.effect === 'damage' && item.side !== 'enemy')
    || (item.effect === 'attack-buff' && (item.side !== 'ally' || item.duration <= 0))
    || (item.scope === 'area' && item.radius <= 0)) throw new Error(`잘못된 기술 데이터: ${item.id}`);
  const scope = item.scope;
  if (scope !== 'single' && scope !== 'area' && scope !== 'all') throw new Error('알 수 없는 기술 범위');
  return { ...item, side: item.side, scope, effect: item.effect };
});
const byId = new Map(skills.map(skill => [skill.id, skill]));
if (byId.size !== skills.length) throw new Error('기술 ID가 중복되었습니다.');
const skillAssignments = new Map(Object.entries(assignments));
export function getCardSkill(cardId: string): Skill {
  const card = findPokemonCard(cardId);
  const skillId = card && skillAssignments.get(card.id);
  const skill = skillId && byId.get(skillId);
  if (!skill) throw new Error(`카드 기술 연결 누락: ${cardId}`);
  return skill;
}
export function describeSkill(skill: Skill): string {
  const scope = skill.scope === 'all' ? '전체' : skill.scope === 'single' ? '단일' : `반경 ${skill.radius}칸`;
  const effect = skill.effect === 'damage' ? `피해 ${skill.power}` : `공격 +${skill.power} / ${skill.duration}초`;
  return `${skill.name} · ${skill.ppCost} PP · ${skill.side === 'enemy' ? '적' : '아군'} ${scope} · ${effect}`;
}
